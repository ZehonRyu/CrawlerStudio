import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle, XCircle, Loader2, RefreshCw, Activity } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { envApi, EnvCheckResult } from '@/lib/api'

const ENV_CHECK_KEY = 'mediacrawler_env_checked'

interface EnvironmentCheckProps {
  onCheckComplete: (success: boolean) => void
}

// 检查是否已经通过环境检测
export function isEnvChecked(): boolean {
  return localStorage.getItem(ENV_CHECK_KEY) === 'true'
}

// 清除环境检测状态
export function clearEnvCheck(): void {
  localStorage.removeItem(ENV_CHECK_KEY)
}

export function EnvironmentCheck({ onCheckComplete }: EnvironmentCheckProps) {
  const { t } = useTranslation('env')
  const [status, setStatus] = useState<'checking' | 'success' | 'error'>('checking')
  const [result, setResult] = useState<EnvCheckResult | null>(null)
  const [showDetails, setShowDetails] = useState(false)

  const checkEnvironment = async () => {
    setStatus('checking')
    setResult(null)
    try {
      const response = await envApi.check()
      setResult(response.data)
      if (response.data.success) {
        setStatus('success')
        // 存储到 localStorage
        localStorage.setItem(ENV_CHECK_KEY, 'true')
        // 成功后延迟关闭
        setTimeout(() => onCheckComplete(true), 1500)
      } else {
        setStatus('error')
      }
    } catch (error) {
      setResult({
        success: false,
        message: t('defaultError'),
        error: t('defaultErrorHint')
      })
      setStatus('error')
    }
  }

  useEffect(() => {
    checkEnvironment()
  }, [])

  const handleSkip = () => {
    localStorage.setItem(ENV_CHECK_KEY, 'true')
    onCheckComplete(false)
  }

  const handleRetry = () => {
    checkEnvironment()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-md">
      <div className="animate-slide-up w-full max-w-md rounded-3xl border border-cyber-border-subtle bg-cyber-bg-panel p-6 shadow-[var(--shadow-float)]">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyber-neon-cyan/10 text-cyber-neon-cyan ring-1 ring-inset ring-cyber-neon-cyan/15">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight text-cyber-text-primary">
              {t('title')}
            </h2>
            <p className="text-[12px] text-cyber-text-muted">{t('subtitle')}</p>
          </div>
        </div>

        {/* Status Display */}
        <div className="mt-5 rounded-2xl border border-cyber-border-subtle bg-cyber-bg-tertiary/60 p-4">
          <div className="flex items-center gap-3">
            {status === 'checking' && (
              <>
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-cyber-neon-cyan" />
                <span className="text-[13px] text-cyber-text-secondary">
                  {t('scanning')}
                </span>
              </>
            )}
            {status === 'success' && (
              <>
                <CheckCircle className="h-5 w-5 shrink-0 text-cyber-neon-green" />
                <span className="text-[13px] font-medium text-cyber-neon-green">
                  {t('success', { message: result?.message })}
                </span>
              </>
            )}
            {status === 'error' && (
              <>
                <XCircle className="h-5 w-5 shrink-0 text-cyber-neon-pink" />
                <span className="text-[13px] font-medium text-cyber-neon-pink">
                  {t('error', { message: result?.message })}
                </span>
              </>
            )}
          </div>

          {/* Error Details */}
          {status === 'error' && result?.error && (
            <div className="mt-3">
              <button
                onClick={() => setShowDetails(!showDetails)}
                className="text-xs font-medium text-cyber-neon-cyan hover:underline"
              >
                {showDetails ? t('hideDetails') : t('showDetails')}
              </button>
              {showDetails && (
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-[#0B1020] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                  {result.error}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Help Text */}
        {status === 'error' && (
          <div className="mt-4 space-y-2 px-1">
            <p className="text-xs font-medium text-cyber-text-secondary">{t('requirements')}</p>
            <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-cyber-text-muted">
              <li>{t('requirementsList.1')}</li>
              <li>{t('requirementsList.2')}</li>
              <li>{t('requirementsList.3')}</li>
            </ol>
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 flex gap-3">
          {status === 'error' && (
            <>
              <Button
                variant="outline"
                className="h-10 flex-1 rounded-xl border-cyber-border-default bg-transparent text-[13px] font-medium text-cyber-text-secondary hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary"
                onClick={handleSkip}
              >
                {t('skipCheck')}
              </Button>
              <Button
                variant="glow"
                className="h-10 flex-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-[13px] font-semibold text-white shadow-lg shadow-indigo-500/20 hover:brightness-110"
                onClick={handleRetry}
              >
                <RefreshCw className="h-4 w-4" />
                {t('retryCheck')}
              </Button>
            </>
          )}
          {status === 'checking' && (
            <Button
              variant="outline"
              className="h-10 w-full rounded-xl border-cyber-border-default bg-transparent text-[13px] font-medium text-cyber-text-secondary hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary"
              onClick={handleSkip}
            >
              {t('skipCheck')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
