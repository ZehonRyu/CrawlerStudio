import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, Loader2, RefreshCw, X } from 'lucide-react'
import { systemApi, type BrowserInstallStatus, type BrowserProbe } from '@/lib/api'

/**
 * 浏览器环境守卫。
 *
 * 爬虫需要一个 Chromium 系内核：优先用用户机器上已装的 Chrome / Edge（零下载），
 * 都没有时才在这里引导下载内置内核。一切正常时不渲染任何东西，不占版面。
 */
export function BrowserGuard() {
  const [probe, setProbe] = useState<BrowserProbe | null>(null)
  const [checking, setChecking] = useState(false)
  const [install, setInstall] = useState<BrowserInstallStatus | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const timer = useRef<number | null>(null)

  const runProbe = useCallback(async () => {
    setChecking(true)
    try {
      const { data } = await systemApi.browser()
      setProbe(data)
    } catch {
      // 探测失败不打扰用户，交给任务启动时的真实报错兜底
    } finally {
      setChecking(false)
    }
  }, [])

  // 首屏稳定后再探测，避免和后端启动抢资源
  useEffect(() => {
    const id = window.setTimeout(runProbe, 1200)
    return () => window.clearTimeout(id)
  }, [runProbe])

  // 下载中轮询进度
  useEffect(() => {
    if (!install || install.state !== 'running') return
    timer.current = window.setTimeout(async () => {
      try {
        const { data } = await systemApi.installProgress()
        setInstall(data)
        if (data.state === 'done') {
          runProbe()
        }
      } catch {
        /* 忽略单次轮询失败 */
      }
    }, 1500)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [install, runProbe])

  const startInstall = async () => {
    try {
      await systemApi.installBrowser()
      const { data } = await systemApi.installProgress()
      setInstall(data)
    } catch {
      setInstall({
        state: 'error',
        error: '无法启动下载，请稍后重试',
        progress: 0,
        log: [],
        bundled_installed: false,
        target: '',
      })
    }
  }

  // 有可用浏览器，或用户已手动关掉提示 -> 什么都不显示
  if (!probe || probe.ok || dismissed) return null

  const running = install?.state === 'running'
  const failed = install?.state === 'error'

  return (
    <div className="flex-shrink-0 rounded-2xl border border-amber-300/70 bg-amber-50/90 p-3.5 shadow-sm dark:border-amber-400/30 dark:bg-amber-500/10">
      <div className="flex flex-wrap items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <AlertTriangle className="h-4 w-4" />}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-amber-900 dark:text-amber-200">
            {running ? '正在下载浏览器内核…' : '未检测到可用的浏览器'}
          </p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-amber-800/90 dark:text-amber-200/80">
            {running
              ? `${install?.progress ?? 0}% · 下载完成后会自动继续，关闭页面不影响后台下载。`
              : '采集任务需要 Chrome 或 Edge 浏览器。你可以自行安装任一款，或点右侧按钮下载内置内核（约 150MB，只需一次）。'}
          </p>

          {running && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-amber-500/20">
              <div
                className="h-full rounded-full bg-amber-500 transition-all duration-500"
                style={{ width: `${Math.max(4, install?.progress ?? 4)}%` }}
              />
            </div>
          )}

          {failed && (
            <p className="mt-2 break-all text-[11px] text-red-600 dark:text-red-400">
              下载失败：{install?.error || '未知错误'}
              {install?.log?.length ? ` · ${install.log[install.log.length - 1]}` : ''}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!running && (
            <>
              <button
                type="button"
                onClick={runProbe}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-white/70 px-2.5 text-[12px] font-medium text-amber-800 transition hover:bg-white dark:bg-transparent dark:text-amber-200 dark:hover:bg-amber-500/10"
              >
                {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                重新检测
              </button>
              <button
                type="button"
                onClick={startInstall}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[12px] font-semibold text-white shadow-sm transition hover:bg-amber-600"
              >
                <Download className="h-3.5 w-3.5" />
                下载内置浏览器
              </button>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                title="忽略提示"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-amber-700/70 transition hover:bg-amber-500/10 hover:text-amber-900 dark:text-amber-300/70"
              >
                <X className="h-4 w-4" />
              </button>
            </>
          )}
          {running && (
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-amber-800 dark:text-amber-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              后台进行中
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
