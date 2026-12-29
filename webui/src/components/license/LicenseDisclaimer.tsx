import { useTranslation } from 'react-i18next'
import { ShieldAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

const LICENSE_KEY = 'mediacrawler_license_accepted'

// 检查是否已经接受协议
export function isLicenseAccepted(): boolean {
  return localStorage.getItem(LICENSE_KEY) === 'true'
}

// 清除协议接受状态
export function clearLicenseAccepted(): void {
  localStorage.removeItem(LICENSE_KEY)
}

interface LicenseDisclaimerProps {
  onAccept: () => void
  /** 从顶栏主动打开时允许关闭；首次进入（尚未同意）时不要传，避免绕过协议 */
  onClose?: () => void
}

export function LicenseDisclaimer({ onAccept, onClose }: LicenseDisclaimerProps) {
  const { t } = useTranslation('license')

  const handleConfirm = () => {
    localStorage.setItem(LICENSE_KEY, 'true')
    onAccept()
  }

  const handleDecline = () => {
    // 尝试关闭当前标签页（不会关闭整个浏览器，只关闭当前tab）
    try {
      // 方式1: 直接关闭当前标签页
      window.close()

      // 方式2: 将当前标签页导航到空白页
      setTimeout(() => {
        window.location.href = 'about:blank'
      }, 100)
    } catch {
      // 忽略错误
    }

    // 如果无法关闭（浏览器安全限制），显示拒绝访问页面
    setTimeout(() => {
      document.body.innerHTML = `
        <div style="
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 100vh;
          background: #0b0f19;
          color: #e2e8f0;
          font-family: Inter, 'PingFang SC', system-ui, sans-serif;
          text-align: center;
          padding: 24px;
        ">
          <div style="width: 56px; height: 56px; border-radius: 18px; background: rgba(244,63,94,0.12); display: flex; align-items: center; justify-content: center; margin-bottom: 20px; color: #fb7185; font-size: 26px;">✕</div>
          <div style="font-size: 22px; font-weight: 600; margin-bottom: 8px;">访问已拒绝</div>
          <div style="font-size: 13px; color: #94a3b8;">您未同意使用条款，请关闭此标签页</div>
        </div>
      `
    }, 200)
  }

  const rules = ['line1', 'line2', 'line3', 'line4']

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('title')}
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/50 px-4 py-8 backdrop-blur-md"
    >
      <div className="animate-slide-up relative w-full max-w-xl overflow-hidden rounded-3xl border border-cyber-border-subtle bg-cyber-bg-panel p-6 shadow-[var(--shadow-float)] md:p-7">
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            title="关闭"
            className="absolute right-3 top-3 rounded-lg p-1.5 text-cyber-text-muted transition-colors hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
        {/* Header */}
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 ring-1 ring-inset ring-rose-500/20 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-tight text-cyber-text-primary">
              {t('title')}
            </h2>
            <p className="mt-1 text-[13px] text-cyber-text-secondary">
              {t('warning')}
            </p>
          </div>
        </div>

        {/* Rules */}
        <div className="mt-5 space-y-3 rounded-2xl border border-cyber-border-subtle bg-cyber-bg-tertiary/60 p-4">
          {rules.map((key, index) => (
            <div key={key} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyber-bg-panel text-[11px] font-semibold text-cyber-text-secondary ring-1 ring-inset ring-cyber-border-subtle">
                {index + 1}
              </span>
              <span className="text-[13px] leading-relaxed text-cyber-text-secondary">
                {t(`content.${key}`)}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-4 px-1 text-xs leading-relaxed text-cyber-text-muted">
          {t('footerNote')}
        </p>

        {/* Actions */}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <Button
            onClick={handleDecline}
            variant="outline"
            className="h-11 flex-1 rounded-xl border-cyber-border-default bg-transparent text-sm font-medium text-cyber-text-secondary hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary"
          >
            {t('decline')}
          </Button>
          <Button
            onClick={handleConfirm}
            className="h-11 flex-1 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition-all hover:brightness-110"
          >
            {t('confirm')}
          </Button>
        </div>
      </div>
    </div>
  )
}
