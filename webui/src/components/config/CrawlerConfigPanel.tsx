import type { ComponentType, ReactNode, KeyboardEvent } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, BookmarkPlus, ChevronDown, ChevronUp, Database, Globe, Image as ImageIcon, KeyRound, Loader2, MessageSquare, Play, Save, Sparkles, Square, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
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
import api from '@/lib/api'
import {
  deletePreset,
  loadPresets,
  savePreset,
  validateConfig,
  type ConfigPreset,
} from '@/lib/presets'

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

interface CrawlerConfigPanelProps {
  collapsed: boolean
  onToggleCollapsed: (collapsed: boolean) => void
}

export function CrawlerConfigPanel({ collapsed, onToggleCollapsed }: CrawlerConfigPanelProps) {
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
  useEffect(() => {
    if (isRunning) onToggleCollapsed(true)
  }, [isRunning, onToggleCollapsed])

  // 配置预设（localStorage，Cookie 不落盘）
  const [presets, setPresets] = useState<ConfigPreset[]>(() => loadPresets())
  const [selectedPresetId, setSelectedPresetId] = useState('')
  const [presetName, setPresetName] = useState('')
  const [saveDialogOpen, setSaveDialogOpen] = useState(false)

  const applyPreset = (id: string) => {
    setSelectedPresetId(id)
    const preset = presets.find((p) => p.id === id)
    if (!preset) return
    updateConfig({ ...preset.config, cookies: config.cookies })
    toast.success(`已载入预设「${preset.name}」`)
  }

  const handleSavePreset = () => {
    const name = presetName.trim()
    if (!name) return
    setPresets(savePreset(name, config))
    setPresetName('')
    setSaveDialogOpen(false)
    toast.success(`已保存预设「${name}」（Cookie 不会保存）`)
  }

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)

  const handleDeletePreset = () => {
    if (!selectedPresetId) return
    setDeleteDialogOpen(true)
  }

  const confirmDeletePreset = () => {
    const target = presets.find((p) => p.id === selectedPresetId) || null
    setPresets(deletePreset(selectedPresetId))
    setSelectedPresetId('')
    setDeleteDialogOpen(false)
    toast.success(`已删除预设「${target?.name ?? ''}」`, {
      action: target
        ? {
            label: '撤销',
            onClick: () => {
              setPresets(savePreset(target.name, target.config))
            },
          }
        : undefined,
    })
  }

  // ---------------------------------------------------------------- 创作者 ID 自动识别
  const [resolving, setResolving] = useState(false)
  const [resolveHint, setResolveHint] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)

  const autoResolveCreators = async (raw?: string) => {
    // 小红书必须保留带 xsec_token 的完整分享链接，替换成裸 ID 反而抓不到，跳过
    if (config.platform === 'xhs') return
    const text = (raw ?? config.creator_ids).trim()
    if (!text || resolving) return
    setResolving(true)
    setResolveHint(null)
    try {
      const { data } = await api.post<{ ok: boolean; ids: string[]; details?: unknown[] }>(
        '/crawler/resolve-creator',
        { platform: config.platform, text },
      )
      if (data.ok && data.ids?.length) {
        updateConfig({ creator_ids: data.ids.join('\n') })
        toast.success(`已识别 ${data.ids.length} 个创作者 ID`)
      } else {
        setResolveHint('没认出创作者 ID，粘贴博主主页链接或分享文案再试一次')
      }
    } catch {
      setResolveHint('识别失败，请稍后再试')
    } finally {
      setResolving(false)
    }
  }

  const handleCreatorPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text')
    // 只有粘进来的是链接/分享文案时才自动识别，手工敲 ID 不打扰
    if (!/https?:\/\//.test(pasted)) return
    window.setTimeout(() => autoResolveCreators(pasted), 60)
  }

  const handleCreatorBlur = () => {
    // 粘贴后立即点别处时 onPaste 也能兜住，这里再补一次 (只在明显是链接时)
    if (resolving) return
    const text = config.creator_ids
    if (!/https?:\/\//.test(text) || /\/user\/|profile\/|space\.bilibili/.test(text)) {
      // 已是可直读的主页链接就不打扰
      if (!/v\.douyin\.com|xhslink|b23\.tv|v\.kuaishou/.test(text)) return
    }
    autoResolveCreators()
  }

  const validationError = validateConfig(config)

  const platformLabel = t(`options.platforms.${config.platform}`, { defaultValue: config.platform })
  const typeLabel = t(`options.crawlerTypes.${config.crawler_type}`, { defaultValue: config.crawler_type })
  const loginLabel = t(`options.loginTypes.${config.login_type}`, { defaultValue: config.login_type })
  const saveLabel = t(`options.saveOptions.${config.save_option}`, { defaultValue: config.save_option })

  const startButton = (
    <Button
      onClick={handleStart}
      disabled={isBusy || Boolean(validationError)}
      title={validationError || undefined}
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
          onClick={() => onToggleCollapsed(false)}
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
          onClick={() => onToggleCollapsed(true)}
          className="inline-flex items-center gap-1 rounded-full border border-cyber-border-subtle bg-cyber-bg-panel/70 px-3 py-1 text-[11px] font-medium text-cyber-text-secondary transition-colors hover:border-cyber-neon-cyan/40 hover:text-cyber-neon-cyan"
          title="收起配置，把屏幕留给任务指挥舱"
        >
          <ChevronUp className="h-3 w-3" />
          收起
        </button>
      </div>

      {/* Preset bar: one-click load / save / delete */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cyber-border-subtle bg-cyber-bg-panel/70 px-3 py-2">
        <BookmarkPlus className="h-3.5 w-3.5 text-cyber-text-muted" />
        <span className="text-[11px] font-medium text-cyber-text-secondary">配置预设</span>
        <select
          value={selectedPresetId}
          onChange={(e) => applyPreset(e.target.value)}
          className="h-7 min-w-[180px] rounded-md border border-cyber-border-subtle bg-cyber-bg-tertiary px-2 text-[11px] text-cyber-text-primary outline-none focus:border-cyber-neon-cyan/60"
          title="一键填入已保存的采集配置"
        >
          <option value="">
            {presets.length > 0 ? '选择预设快速填入…' : '还没有保存过预设'}
          </option>
          {presets.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
        <button
          onClick={() => setSaveDialogOpen(true)}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-cyber-border-subtle bg-cyber-bg-tertiary px-2 text-[11px] text-cyber-text-secondary transition-colors hover:border-cyber-neon-cyan/40 hover:text-cyber-neon-cyan"
        >
          <Save className="h-3 w-3" />
          保存当前
        </button>
        <button
          onClick={handleDeletePreset}
          disabled={!selectedPresetId}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-cyber-border-subtle bg-cyber-bg-tertiary px-2 text-[11px] text-cyber-text-muted transition-colors hover:border-rose-500/40 hover:text-rose-500 disabled:opacity-40"
          title="删除选中的预设"
        >
          <Trash2 className="h-3 w-3" />
          删除
        </button>
        <span className="ml-auto hidden text-[10px] text-cyber-text-muted md:inline">
          {presets.length > 0
            ? '预设不保存 Cookie · 当前配置自动记忆'
            : '配置好之后点「保存当前」就能存成预设 · 当前配置自动记忆'}
        </span>
      </div>

      {/* Row 1: Three Config Columns */}
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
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
                onPaste={handleCreatorPaste}
                onBlur={handleCreatorBlur}
                disabled={isDisabled}
                placeholder={t(`field.creatorIdsPlaceholder.${config.platform}`, t('field.creatorIdsPlaceholder.default'))}
                className={textareaClass}
              />
              {resolving && (
                <p className="flex items-center gap-1.5 text-[11px] text-cyber-text-muted">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  正在识别…
                </p>
              )}
              {!resolving && resolveHint && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-cyber-neon-orange">{resolveHint}</span>
                  <button
                    type="button"
                    onClick={() => autoResolveCreators()}
                    className="text-cyber-text-secondary underline decoration-dotted underline-offset-2 transition hover:text-cyber-neon-cyan"
                  >
                    再试一次
                  </button>
                  {config.platform === 'dy' && (
                    <button
                      type="button"
                      onClick={() => setHelpOpen(true)}
                      className="text-cyber-text-secondary underline decoration-dotted underline-offset-2 transition hover:text-cyber-neon-cyan"
                    >
                      怎么找
                    </button>
                  )}
                </div>
              )}
              <ParsedIdList
                value={config.creator_ids}
                platform={config.platform}
                type="creator"
                onChange={(text) => updateConfig({ creator_ids: text })}
                disabled={isDisabled}
              />
              {config.platform === 'dy' && (
                <>
                  {dyCreatorInvalidCount > 1 ? (
                    <div className="flex items-start gap-2 rounded-xl border border-cyber-neon-orange/25 bg-cyber-neon-orange/10 px-3 py-2.5 text-[11px] leading-relaxed text-cyber-neon-orange">
                      <AlertTriangle className="mt-[1px] h-3.5 w-3.5 flex-shrink-0" />
                      <span>{t('field.dyCreatorInvalid', { count: dyCreatorInvalidCount })}</span>
                    </div>
                  ) : null}
                  {helpOpen && (
                    <DouyinCreatorHelp
                      disabled={isDisabled}
                      autoOpen
                      onFill={(text) => updateConfig({ creator_ids: text })}
                    />
                  )}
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
        {validationError && (
          <p className="flex items-center gap-1.5 px-1 text-[11px] text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-3 w-3 flex-shrink-0" />
            {validationError}
          </p>
        )}
      </div>

      {stopConfirm}

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>删除这个预设？</DialogTitle>
            <DialogDescription>
              将删除「{presets.find((p) => p.id === selectedPresetId)?.name ?? ''}」。删除后当前配置不受影响，
              需要的话可以再从「保存当前」存一次。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              取消
            </Button>
            <Button variant="destructive" onClick={confirmDeletePreset}>
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>保存配置预设</DialogTitle>
            <DialogDescription>
              记住当前平台、模式、关键词与输出选项，下次一键载入。Cookie 不会被保存。
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSavePreset()
            }}
            placeholder="例如：小红书 AI 工具关键词"
            className="h-10 text-[13px]"
          />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSaveDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={handleSavePreset} disabled={!presetName.trim()}>
              保存预设
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
