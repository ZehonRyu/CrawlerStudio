import type { ComponentType, ReactNode, KeyboardEvent } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ChevronDown, ChevronUp, Database, Globe, Image as ImageIcon, KeyRound, MessageSquare, Play, Sparkles, Square, X } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useCrawlerStore } from '@/store/crawlerStore'
import { usePlatforms, useConfigOptions, useStartCrawler, useStopCrawler } from '@/hooks/useCrawler'
import { ParsedIdList } from './ParsedIdList'
import { DouyinCreatorHelp } from './DouyinCreatorHelp'
import { parseMultipleUrls } from '@/lib/urlParser'

type SectionProps = {
  title: string
  description: string
  icon: ComponentType<{ className?: string }>
  children: ReactNode
  className?: string
}

function Section({ title, description, icon: Icon, children, className = '' }: SectionProps) {
  return (
    <section className={`flex flex-col rounded-2xl border border-cyber-border-subtle bg-cyber-bg-panel/90 p-5 shadow-[var(--shadow-card)] backdrop-blur-sm ${className}`}>
      <header className="mb-4 flex items-center gap-3">
        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-cyber-neon-cyan/10 text-cyber-neon-cyan ring-1 ring-inset ring-cyber-neon-cyan/15">
          <Icon className="h-[18px] w-[18px]" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold tracking-tight text-cyber-text-primary">
            {title}
          </div>
          <div className="truncate text-[11px] leading-snug text-cyber-text-muted">
            {description}
          </div>
        </div>
      </header>
      <div className="flex-1 space-y-4">
        {children}
      </div>
    </section>
  )
}

type FieldProps = {
  label: string
  hint?: string
  children: ReactNode
}

function Field({ label, hint, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="space-y-0.5">
        <Label className="text-xs font-medium text-cyber-text-secondary">
          {label}
        </Label>
        {hint ? (
          <p className="text-[11px] leading-snug text-cyber-text-muted">
            {hint}
          </p>
        ) : null}
      </div>
      {children}
    </div>
  )
}

const textareaClass =
  'field-input min-h-[68px] w-full resize-none font-mono text-xs leading-relaxed'

type KeywordInputProps = {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
}

function KeywordInput({ value, onChange, placeholder, disabled }: KeywordInputProps) {
  const [inputValue, setInputValue] = useState('')

  // 将逗号分隔的字符串转换为数组
  const keywords = value ? value.split(',').map((k) => k.trim()).filter(Boolean) : []

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      const trimmed = inputValue.trim()
      if (trimmed && !keywords.includes(trimmed)) {
        const newKeywords = [...keywords, trimmed]
        onChange(newKeywords.join(','))
        setInputValue('')
      }
    }
  }

  const removeKeyword = (keywordToRemove: string) => {
    const newKeywords = keywords.filter((k) => k !== keywordToRemove)
    onChange(newKeywords.join(','))
  }

  return (
    <div className="space-y-2">
      <Input
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        className="h-10 text-[13px]"
      />
      {keywords.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {keywords.map((keyword) => (
            <span
              key={keyword}
              className="inline-flex items-center gap-1.5 rounded-full bg-cyber-neon-cyan/10 px-2.5 py-1 text-xs font-medium text-cyber-neon-cyan ring-1 ring-inset ring-cyber-neon-cyan/20"
            >
              {keyword}
              {!disabled && (
                <button
                  type="button"
                  onClick={() => removeKeyword(keyword)}
                  className="rounded-full p-0.5 transition-colors hover:bg-cyber-neon-cyan/15 hover:text-cyber-neon-pink"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

type OptionRowProps = {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  icon?: ComponentType<{ className?: string }>
  title: string
  hint?: string
}

function OptionRow({ checked, onCheckedChange, disabled, icon: Icon, title, hint }: OptionRowProps) {
  return (
    <div
      onClick={() => {
        if (!disabled) onCheckedChange?.(!checked)
      }}
      className={`flex items-start gap-3 rounded-xl border border-cyber-border-subtle bg-cyber-bg-tertiary/60 px-3.5 py-3 transition-colors ${
        disabled ? 'opacity-60' : 'cursor-pointer hover:border-cyber-neon-cyan/25'
      }`}
    >
      <div className="pt-0.5" onClick={(event) => event.stopPropagation()}>
        <Checkbox
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={disabled}
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {Icon ? <Icon className="h-3.5 w-3.5 text-cyber-text-muted" /> : null}
          <p className="text-[13px] font-medium leading-tight text-cyber-text-primary">{title}</p>
        </div>
        {hint ? (
          <p className="mt-1 text-[11px] leading-snug text-cyber-text-muted">{hint}</p>
        ) : null}
      </div>
    </div>
  )
}

export function CrawlerConfigPanel() {
  const { t } = useTranslation('config')
  const config = useCrawlerStore((state) => state.config)
  const updateConfig = useCrawlerStore((state) => state.updateConfig)
  const status = useCrawlerStore((state) => state.status)

  const { data: platforms } = usePlatforms()
  const { data: options } = useConfigOptions()
  const { mutate: startCrawler, isPending: isStarting } = useStartCrawler()
  const { mutate: stopCrawler, isPending: isStopping } = useStopCrawler()

  // 多任务：运行中仍然允许改配置、继续开新任务，只有"正在停止"时才锁表单
  const isDisabled = status === 'stopping'
  const isRunning = status === 'running'
  const isBusy = isStarting || isStopping || status === 'stopping'

  // 抖音创作者模式：粘错内容时给出具体原因，而不是只留一个橙色小标签
  const dyCreatorInvalidCount = useMemo(() => {
    if (config.platform !== 'dy' || config.crawler_type !== 'creator') return 0
    return parseMultipleUrls(config.creator_ids, 'dy')
      .filter((item) => !item.isValid || item.type === 'video')
      .length
  }, [config.platform, config.crawler_type, config.creator_ids])

  const handleStart = () => {
    startCrawler(config)
  }

  // 停止全部会中断所有任务，误点代价高，所以先确认一次
  const [confirmStopOpen, setConfirmStopOpen] = useState(false)

  const handleStop = () => {
    setConfirmStopOpen(false)
    stopCrawler()
  }

  // 任务跑起来之后配置区自动收起，把屏幕让给指挥舱；随时可展开再改
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    if (isRunning) setCollapsed(true)
  }, [isRunning])

  const platformLabel = t(`options.platforms.${config.platform}`, { defaultValue: config.platform })
  const typeLabel = t(`options.crawlerTypes.${config.crawler_type}`, { defaultValue: config.crawler_type })
  const loginLabel = t(`options.loginTypes.${config.login_type}`, { defaultValue: config.login_type })
  const saveLabel = t(`options.saveOptions.${config.save_option}`, { defaultValue: config.save_option })

  const startButton = (
    <Button
      onClick={handleStart}
      disabled={isBusy}
      className={`rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-sm font-semibold tracking-tight text-white shadow-lg shadow-indigo-500/25 transition-all hover:brightness-110 hover:shadow-indigo-500/35 active:scale-[0.995] disabled:opacity-60 ${
        collapsed ? 'h-9 px-4' : 'h-12 flex-1'
      }`}
    >
      <Play className="h-4 w-4 fill-current" />
      {isStarting ? t('button.initiating') : t('button.startNewTask')}
    </Button>
  )

  const stopButton = isRunning ? (
    <Button
      onClick={() => setConfirmStopOpen(true)}
      disabled={isBusy}
      className={`rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm font-semibold tracking-tight text-rose-600 transition-colors hover:bg-rose-500/15 dark:text-rose-400 ${
        collapsed ? 'h-9 px-3' : 'h-12 px-5'
      }`}
    >
      <Square className="h-3.5 w-3.5 fill-current" />
      {isStopping ? t('button.stopping') : t('button.stopAll')}
    </Button>
  ) : null

  const stopConfirm = (
    <Dialog open={confirmStopOpen} onOpenChange={setConfirmStopOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>停止全部任务？</DialogTitle>
          <DialogDescription>
            正在运行和排队的任务都会被结束。已抓到的数据会保留在 data/ 目录，任务报告可在卡片上导出。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setConfirmStopOpen(false)}>
            取消
          </Button>
          <Button
            onClick={handleStop}
            className="bg-rose-600 text-white hover:bg-rose-500"
          >
            确认停止
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  /* ---------------- 收起态：一行摘要，屏幕全留给指挥舱 ---------------- */
  if (collapsed) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-cyber-border-subtle bg-cyber-bg-panel px-3 py-2 shadow-[var(--shadow-soft)]">
        <button
          onClick={() => setCollapsed(false)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-cyber-text-secondary transition-colors hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary"
          title="展开采集配置"
        >
          <ChevronDown className="h-3.5 w-3.5" />
          {t('section.targetMatrix.title')}
        </button>

        <span className="h-4 w-px bg-cyber-border-subtle" />

        <span className="rounded-md bg-cyber-bg-tertiary px-2 py-0.5 text-[11px] text-cyber-text-secondary">
          {platformLabel} · {typeLabel}
        </span>
        <span className="max-w-[240px] truncate rounded-md bg-cyber-neon-cyan/10 px-2 py-0.5 text-[11px] text-cyber-neon-cyan">
          {config.keywords || t('field.keywordsPlaceholder')}
        </span>
        <span className="rounded-md bg-cyber-bg-tertiary px-2 py-0.5 text-[11px] text-cyber-text-muted">
          {loginLabel} · {saveLabel}
          {config.enable_comments ? ' · 评论' : ''}
          {config.headless ? ' · 无头' : ''}
        </span>

        <div className="ml-auto flex items-center gap-2">
          {startButton}
          {stopButton}
        </div>
        {stopConfirm}
      </div>
    )
  }

  return (
    <div className="animate-slide-up space-y-5">
      {/* Page heading */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            <h1 className="text-[21px] font-semibold tracking-tight text-cyber-text-primary">
              {t('hero.title')}
            </h1>
          </div>
          <p className="mt-1 text-[13px] text-cyber-text-secondary">
            {t('hero.subtitle')}
          </p>
        </div>
        <span className="hidden rounded-full border border-cyber-border-subtle bg-cyber-bg-panel/70 px-3 py-1 text-[11px] font-medium text-cyber-text-muted sm:inline-flex">
          {t('hero.badge')}
        </span>
        <button
          onClick={() => setCollapsed(true)}
          className="inline-flex items-center gap-1 rounded-full border border-cyber-border-subtle bg-cyber-bg-panel/70 px-3 py-1 text-[11px] font-medium text-cyber-text-secondary transition-colors hover:border-cyber-neon-cyan/40 hover:text-cyber-neon-cyan"
          title="收起配置，把屏幕留给任务指挥舱"
        >
          <ChevronUp className="h-3 w-3" />
          收起
        </button>
      </div>

      {/* Row 1: Three Config Columns */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        {/* Column 1: Target & Mode Section */}
        <Section
          title={t('section.targetMatrix.title')}
          description={t('section.targetMatrix.description')}
          icon={Globe}
        >
          <Field label={t('field.platform')}>
            <Select
              value={config.platform}
              onValueChange={(value) => updateConfig({ platform: value })}
              disabled={isDisabled}
            >
              <SelectTrigger className="h-10 text-[13px]">
                <SelectValue placeholder={t('field.platformPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {platforms?.map((platform) => (
                  <SelectItem key={platform.value} value={platform.value}>
                    {t(`options.platforms.${platform.value}`, { defaultValue: platform.label })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label={t('field.crawlType')}>
              <Select
                value={config.crawler_type}
                onValueChange={(value) => updateConfig({ crawler_type: value })}
                disabled={isDisabled}
              >
                <SelectTrigger className="h-10 text-[13px]">
                  <SelectValue placeholder={t('field.crawlTypePlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {options?.crawler_types.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {t(`options.crawlerTypes.${type.value}`, { defaultValue: type.label })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label={t('field.startPage')}>
              <Input
                type="number"
                min={1}
                value={config.start_page}
                onChange={(e) => updateConfig({ start_page: parseInt(e.target.value) || 1 })}
                disabled={isDisabled}
                className="h-10 text-[13px]"
              />
            </Field>
          </div>

          {/* 根据爬虫类型显示不同的输入框 */}
          {config.crawler_type === 'search' && (
            <Field label={t('field.keywords')} hint={t('field.keywordsHint')}>
              <KeywordInput
                placeholder={t('field.keywordsPlaceholder')}
                value={config.keywords}
                onChange={(keywords) => updateConfig({ keywords })}
                disabled={isDisabled}
              />
            </Field>
          )}

          {config.crawler_type === 'detail' && (
            <Field label={t('field.specifiedIds')} hint={t('field.specifiedIdsHint')}>
              <textarea
                value={config.specified_ids}
                onChange={(e) => updateConfig({ specified_ids: e.target.value })}
                disabled={isDisabled}
                placeholder={t(`field.specifiedIdsPlaceholder.${config.platform}`, t('field.specifiedIdsPlaceholder.default'))}
                className={textareaClass}
              />
              <ParsedIdList
                value={config.specified_ids}
                platform={config.platform}
                type="detail"
                onChange={(text) => updateConfig({ specified_ids: text })}
                disabled={isDisabled}
              />
              {config.platform === 'xhs' && (
                <div className="rounded-xl border border-cyber-neon-orange/25 bg-cyber-neon-orange/10 px-3 py-2.5 text-[11px] leading-relaxed text-cyber-neon-orange">
                  {t('warning.xhsToken')}
                </div>
              )}
            </Field>
          )}

          {config.crawler_type === 'creator' && (
            <Field label={t('field.creatorIds')} hint={t('field.creatorIdsHint')}>
              <textarea
                value={config.creator_ids}
                onChange={(e) => updateConfig({ creator_ids: e.target.value })}
                disabled={isDisabled}
                placeholder={t(`field.creatorIdsPlaceholder.${config.platform}`, t('field.creatorIdsPlaceholder.default'))}
                className={textareaClass}
              />
              <ParsedIdList
                value={config.creator_ids}
                platform={config.platform}
                type="creator"
                onChange={(text) => updateConfig({ creator_ids: text })}
                disabled={isDisabled}
              />
              {config.platform === 'dy' && (
                <>
                  {dyCreatorInvalidCount > 0 ? (
                    <div className="flex items-start gap-2 rounded-xl border border-cyber-neon-orange/25 bg-cyber-neon-orange/10 px-3 py-2.5 text-[11px] leading-relaxed text-cyber-neon-orange">
                      <AlertTriangle className="mt-[1px] h-3.5 w-3.5 flex-shrink-0" />
                      <span>{t('field.dyCreatorInvalid', { count: dyCreatorInvalidCount })}</span>
                    </div>
                  ) : null}
                  <DouyinCreatorHelp
                    disabled={isDisabled}
                    autoOpen={dyCreatorInvalidCount > 0}
                    onFill={(text) => updateConfig({ creator_ids: text })}
                  />
                </>
              )}
              {config.platform === 'xhs' && (
                <div className="rounded-xl border border-cyber-neon-orange/25 bg-cyber-neon-orange/10 px-3 py-2.5 text-[11px] leading-relaxed text-cyber-neon-orange">
                  {t('warning.xhsToken')}
                </div>
              )}
            </Field>
          )}
        </Section>

        {/* Column 2: Authentication Section */}
        <Section
          title={t('section.authMatrix.title')}
          description={t('section.authMatrix.description')}
          icon={KeyRound}
        >
          <Field label={t('field.loginMethod')}>
            <Select
              value={config.login_type}
              onValueChange={(value) => updateConfig({ login_type: value })}
              disabled={isDisabled}
            >
              <SelectTrigger className="h-10 text-[13px]">
                <SelectValue placeholder={t('field.loginMethodPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {options?.login_types.map((type) => (
                  <SelectItem key={type.value} value={type.value}>
                    {t(`options.loginTypes.${type.value}`, { defaultValue: type.label })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {config.login_type === 'cookie' ? (
            <Field label={t('field.cookies')} hint={t('field.cookiesHint')}>
              <textarea
                value={config.cookies}
                onChange={(e) => updateConfig({ cookies: e.target.value })}
                disabled={isDisabled}
                placeholder={t('field.cookiesPlaceholder')}
                className={`${textareaClass} min-h-[92px]`}
              />
            </Field>
          ) : (
            <div className="rounded-xl border border-dashed border-cyber-border-subtle bg-cyber-bg-tertiary/40 px-3.5 py-3 text-[11px] leading-relaxed text-cyber-text-muted">
              {t('field.qrcodeHint')}
            </div>
          )}

          {config.login_type === 'cookie' && (config.platform === 'xhs' || config.platform === 'dy') ? (
            <div className="rounded-xl border border-cyber-neon-orange/25 bg-cyber-neon-orange/10 px-3 py-2.5 text-[11px] leading-relaxed text-cyber-neon-orange">
              {t('warning.cookieSlider')}
            </div>
          ) : null}
        </Section>

        {/* Column 3: Output & Runtime Section */}
        <Section
          title={t('section.outputConfig.title')}
          description={t('section.outputConfig.description')}
          icon={Database}
        >
          <Field label={t('field.saveFormat')}>
            <Select
              value={config.save_option}
              onValueChange={(value) => updateConfig({ save_option: value })}
              disabled={isDisabled}
            >
              <SelectTrigger className="h-10 text-[13px]">
                <SelectValue placeholder={t('field.saveFormatPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {options?.save_options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {t(`options.saveOptions.${option.value}`, { defaultValue: option.label })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="space-y-2">
            <OptionRow
              checked={config.enable_comments}
              onCheckedChange={(checked) => {
                updateConfig({
                  enable_comments: checked,
                  enable_sub_comments: checked ? config.enable_sub_comments : false,
                })
              }}
              disabled={isDisabled}
              icon={MessageSquare}
              title={t('field.commentExtraction')}
            />

            <OptionRow
              checked={config.enable_sub_comments}
              onCheckedChange={(checked) => updateConfig({ enable_sub_comments: checked })}
              disabled={isDisabled || !config.enable_comments}
              title={t('field.subComments')}
            />

            <OptionRow
              checked={config.enable_media}
              onCheckedChange={(checked) => updateConfig({ enable_media: checked })}
              disabled={isDisabled}
              icon={ImageIcon}
              title={t('field.downloadMedia')}
              hint={t('field.downloadMediaHint')}
            />

            <OptionRow
              checked={config.headless}
              onCheckedChange={(checked) => updateConfig({ headless: checked })}
              disabled={isDisabled}
              title={t('field.headlessMode')}
              hint={t('field.headlessModeHint')}
            />

            <div className="rounded-xl border border-dashed border-cyber-border-subtle bg-cyber-bg-tertiary/40 px-3.5 py-2.5 text-[11px] leading-relaxed text-cyber-text-muted">
              {t('field.politeSleepHint')}
            </div>
          </div>
        </Section>
      </div>

      {/* Row 2: 启动新任务 + 停止全部 */}
      <div className="w-full space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row">
          {startButton}
          {stopButton}
        </div>
        <p className="px-1 text-[11px] leading-relaxed text-cyber-text-muted">
          {t('button.parallelHint')}
        </p>
      </div>

      {stopConfirm}
    </div>
  )
}
