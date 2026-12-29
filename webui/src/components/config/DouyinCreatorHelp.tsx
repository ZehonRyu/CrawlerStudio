import { useEffect, useState } from 'react'
import { Check, ChevronDown, Copy, HelpCircle, Wand2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const SAMPLE_SEC_UID = 'MS4wLjABAAAAUahtOhZo45ip5mDQRuH6Ztom4s20iJZZvvy_xFxPE_m5p8tjXbY76nB76g026oJi'
const SAMPLE_URL = `https://www.douyin.com/user/${SAMPLE_SEC_UID}`

interface DouyinCreatorHelpProps {
  onFill?: (text: string) => void
  disabled?: boolean
  /** 输入明显填错时自动展开，省得用户自己去点 */
  autoOpen?: boolean
}

export function DouyinCreatorHelp({ onFill, disabled, autoOpen }: DouyinCreatorHelpProps) {
  const { t } = useTranslation('config')
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (autoOpen) setOpen(true)
  }, [autoOpen])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_URL)
    } catch {
      // 剪贴板不可用（非 https / 权限被拒）时退化为选中提示，不阻塞用户
      return
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="overflow-hidden rounded-xl border border-cyber-neon-cyan/25 bg-cyber-neon-cyan/[0.07]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-cyber-neon-cyan/10"
      >
        <HelpCircle className="h-3.5 w-3.5 flex-shrink-0 text-cyber-neon-cyan" />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-medium leading-snug text-cyber-neon-cyan">
            {t('help.dyCreator.title')}
          </span>
          <span className="mt-0.5 block text-[10.5px] leading-snug text-cyber-text-muted">
            {t('help.dyCreator.subtitle')}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 flex-shrink-0 text-cyber-text-muted transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open ? (
        <div className="space-y-2.5 border-t border-cyber-neon-cyan/15 px-3 py-3">
          <ol className="space-y-1.5 text-[11px] leading-relaxed text-cyber-text-secondary">
            {[t('help.dyCreator.step1'), t('help.dyCreator.step2'), t('help.dyCreator.step3')].map((step, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-[1px] flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-cyber-neon-cyan/15 text-[9.5px] font-semibold text-cyber-neon-cyan">
                  {i + 1}
                </span>
                <span className="min-w-0">{step}</span>
              </li>
            ))}
          </ol>

          <p className="text-[10.5px] leading-relaxed text-cyber-text-muted">
            {t('help.dyCreator.note')}
          </p>

          <div className="space-y-1.5 rounded-lg border border-cyber-border-subtle bg-cyber-bg-primary/60 px-2.5 py-2">
            <div className="text-[10px] font-medium text-cyber-text-muted">
              {t('help.dyCreator.exampleLabel')}
            </div>
            <div className="break-all font-mono text-[10.5px] leading-relaxed text-cyber-text-secondary">
              {SAMPLE_URL}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md border border-cyber-border-subtle px-2 py-1 text-[10.5px] font-medium text-cyber-text-secondary transition-colors hover:border-cyber-neon-cyan/40 hover:text-cyber-neon-cyan"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? t('help.dyCreator.copied') : t('help.dyCreator.copy')}
              </button>
              {onFill ? (
                <button
                  type="button"
                  onClick={() => onFill(SAMPLE_URL)}
                  disabled={disabled}
                  className="inline-flex items-center gap-1 rounded-md border border-cyber-neon-cyan/30 bg-cyber-neon-cyan/10 px-2 py-1 text-[10.5px] font-medium text-cyber-neon-cyan transition-colors hover:bg-cyber-neon-cyan/15 disabled:opacity-50"
                >
                  <Wand2 className="h-3 w-3" />
                  {t('help.dyCreator.fill')}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
