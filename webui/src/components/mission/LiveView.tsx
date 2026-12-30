import { useEffect, useState } from 'react'
import { Expand, MonitorPlay, Pause, Play, QrCode, Square, Loader2 } from 'lucide-react'
import { useTaskStore, type FrameState } from '@/store/taskStore'
import { tasksApi } from '@/lib/api'
import { formatElapsed, platformMeta, stateMeta } from '@/lib/mission'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { QRCodeDialog } from './QRCodeDialog'

/** 现场画面：看"这个任务此刻在浏览器里做什么" */
export function LiveView() {
  const tasks = useTaskStore((s) => s.tasks)
  const order = useTaskStore((s) => s.order)
  const frames = useTaskStore((s) => s.frames)
  const pendingQr = useTaskStore((s) => s.pendingQr)
  const focusedTaskId = useTaskStore((s) => s.focusedTaskId)
  const setFocused = useTaskStore((s) => s.setFocused)

  const [zoomOpen, setZoomOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [frozenFrame, setFrozenFrame] = useState<FrameState | null>(null)
  const [, setTick] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => setTick((v) => v + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  // 切换观察任务时自动解除定格
  useEffect(() => setFrozenFrame(null), [focusedTaskId])

  const qrTaskId = Object.keys(pendingQr).find((id) => tasks[id]) ?? null
  const pendingKey = Object.keys(pendingQr).sort().join(',')

  // 有任务等扫码就自动弹层（整条流程不用去别的窗口找二维码），全部登完自动收起
  useEffect(() => {
    setQrOpen(pendingKey.length > 0)
  }, [pendingKey])

  const task = focusedTaskId ? tasks[focusedTaskId] : undefined
  const frame = focusedTaskId ? frames[focusedTaskId] : undefined
  const viewFrame = frozenFrame ?? frame
  const frameAge = viewFrame ? Math.max(0, Math.floor(Date.now() / 1000 - viewFrame.ts)) : 0

  const stop = async () => {
    if (!task) return
    try {
      await tasksApi.stop(task.id)
    } catch {
      /* 已结束 */
    }
  }

  const platform = task ? platformMeta(task.platform) : null
  const state = task ? stateMeta(task.state) : null

  return (
    <section className="cyber-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-cyber-border-subtle bg-cyber-bg-panel">
      <header className="flex flex-shrink-0 flex-wrap items-center justify-between gap-2 border-b border-cyber-border-subtle px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <MonitorPlay className="h-3.5 w-3.5 flex-shrink-0 text-cyber-text-muted" />
          <span className="text-[12px] font-semibold text-cyber-text-primary">现场画面</span>
          {task && platform && state ? (
            <>
              <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${platform.chip}`}>
                {platform.label}
              </span>
              <span className="truncate font-mono text-[11px] text-cyber-text-muted">{task.id}</span>
              <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] ring-1 ring-inset ${state.chip}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} />
                {state.label}
              </span>
              <span className="hidden truncate text-[11px] text-cyber-text-secondary sm:inline">
                {task.keyword || '无关键词'} · 第 {task.page || 1} 页
              </span>
            </>
          ) : (
            <span className="text-[11px] text-cyber-text-muted">未选择任务</span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {order.length > 0 && (
            <select
              value={focusedTaskId ?? ''}
              onChange={(e) => setFocused(e.target.value || null)}
              className="h-7 max-w-[120px] rounded-md border border-cyber-border-subtle bg-cyber-bg-tertiary px-1.5 text-[11px] text-cyber-text-secondary outline-none focus:border-cyber-neon-cyan/60"
              title="切换要观察的任务"
            >
              {order.map((id) => (
                <option key={id} value={id}>
                  {id} · {platformMeta(tasks[id]?.platform ?? '').label}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => setFrozenFrame(frozenFrame ? null : frame ?? null)}
            disabled={!frame}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors disabled:opacity-35 ${
              frozenFrame
                ? 'bg-cyber-neon-cyan/15 text-cyber-neon-cyan'
                : 'text-cyber-text-muted hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary'
            }`}
            title={frozenFrame ? '继续实时刷新画面' : '定格当前帧（扫码或排查细节时很有用）'}
          >
            {frozenFrame ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setQrOpen(true)}
            disabled={!qrTaskId}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors disabled:opacity-35 ${
              qrTaskId
                ? 'bg-amber-500/10 text-amber-600 hover:bg-amber-500/15 dark:text-amber-400'
                : 'text-cyber-text-muted'
            }`}
            title={qrTaskId ? '有任务在等待扫码，点开二维码' : '当前没有任务需要扫码'}
          >
            <QrCode className="h-4 w-4" />
          </button>
          <button
            onClick={() => setZoomOpen(true)}
            disabled={!viewFrame}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-cyber-text-muted transition-colors hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary disabled:opacity-35"
            title="放大画面"
          >
            <Expand className="h-4 w-4" />
          </button>
          {task && (task.state === 'running' || task.state === 'stopping') && (
            <button
              onClick={stop}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-cyber-text-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
              title="停止该任务"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          )}
        </div>
      </header>

      <div className="cyber-panel relative min-h-0 flex-1 bg-cyber-bg-tertiary p-2">
        {viewFrame ? (
          <>
            <img
              src={viewFrame.src}
              alt="任务浏览器实时画面"
              className={`h-full w-full rounded-md object-contain ring-1 ring-black/10 dark:ring-white/10 ${
                frozenFrame ? 'opacity-90 saturate-75' : ''
              }`}
            />
            <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5 rounded border border-white/10 bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-sm">
              <span className={`h-1.5 w-1.5 rounded-full ${frozenFrame ? 'bg-sky-400' : 'animate-pulse bg-red-400'}`} />
              {frozenFrame ? 'FROZEN · 已定格' : `LIVE · 约 0.6s/帧 · 延迟 ${frameAge}s`}
              <span className="text-white/55">{viewFrame.w}×{viewFrame.h}</span>
              {platform && <span className={`h-1.5 w-1.5 rounded-full ${platform.dot}`} />}
            </div>
            {task && pendingQr[task.id] && (
              <button
                onClick={() => setQrOpen(true)}
                className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-amber-500/95 py-1.5 text-[11px] font-medium text-white"
              >
                <QrCode className="h-4 w-4" />
                该任务正在等待扫码登录 · 点击在界面内扫码
              </button>
            )}
          </>
        ) : (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 px-8 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-cyber-border-default text-cyber-text-muted">
              {task && (task.state === 'running' || task.state === 'queued') ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MonitorPlay className="h-4 w-4" />
              )}
            </div>
            <p className="text-[12px] font-medium text-cyber-text-secondary">
              {!task
                ? '左侧选一个任务，这里会显示它此刻的页面'
                : task.state === 'queued'
                  ? '排队中：等前面的任务腾出并发名额'
                  : task.state === 'running'
                    ? '正在连接该任务的浏览器画面…（第一帧通常 1–3 秒内到）'
                    : '任务已结束，不再截图'}
            </p>
            {task?.state === 'running' && (
              <p className="max-w-sm text-[11px] leading-relaxed text-cyber-text-muted">
                浏览器刚启动时 CDP 端口还没就绪；如果一直不出画面，通常是登录窗口被关掉或 headless 崩溃，
                对应的原始日志抽屉里能看到原因。
              </p>
            )}
          </div>
        )}
      </div>

      <footer className="flex flex-shrink-0 items-center justify-between border-t border-cyber-border-subtle px-3 py-1.5 text-[10px] text-cyber-text-muted">
        <span>
          {task
            ? `CDP :${task.cdp_port || '—'} · 已运行 ${formatElapsed(task.started_at, task.ended_at)}`
            : 'CDP 端口按任务独立分配，多开不互抢浏览器'}
        </span>
        <span>{viewFrame ? `${frozenFrame ? '定格于' : '最后更新'} ${frameAge}s 前` : '无画面'}</span>
      </footer>

      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent className="max-w-[92vw]">
          <DialogTitle className="sr-only">现场画面（放大）</DialogTitle>
          <div className="overflow-hidden rounded-lg border border-cyber-border-subtle bg-cyber-bg-secondary">
            {viewFrame && <img src={viewFrame.src} alt="放大后的现场画面" className="max-h-[80vh] w-full object-contain" />}
          </div>
        </DialogContent>
      </Dialog>

      <QRCodeDialog open={qrOpen} onOpenChange={setQrOpen} taskId={qrTaskId ?? focusedTaskId} />
    </section>
  )
}
