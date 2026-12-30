import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Copy, Focus, Square, MonitorPlay } from 'lucide-react'
import { toast } from 'sonner'
import { useTaskStore } from '@/store/taskStore'
import { useCrawlerStore } from '@/store/crawlerStore'
import { useUiStore } from '@/store/uiStore'
import { tasksApi, downloadUrl } from '@/lib/api'
import { formatElapsed, platformMeta, stateMeta } from '@/lib/mission'
import type { TaskSummary } from '@/types/crawler'

interface TaskCardProps {
  task: TaskSummary
  focused: boolean
  nowMs: number
}

export function TaskCard({ task, focused, nowMs }: TaskCardProps) {
  const frames = useTaskStore((s) => s.frames)
  const setFocused = useTaskStore((s) => s.setFocused)
  const pendingQr = useTaskStore((s) => s.pendingQr)
  const updateConfig = useCrawlerStore((s) => s.updateConfig)
  const setConfigCollapsed = useUiStore((s) => s.setConfigCollapsed)

  const platform = platformMeta(task.platform)
  const state = stateMeta(task.state)
  const frame = frames[task.id]
  const needsLogin = Boolean(pendingQr[task.id])
  const active = task.state === 'running' || task.state === 'queued' || task.state === 'stopping'
  const isLive = task.state === 'running'

  // 状态切到 running 的瞬间扫过一道光线（只播一次）
  const prevState = useRef(task.state)
  const [sweepKey, setSweepKey] = useState(0)
  useEffect(() => {
    if (prevState.current !== 'running' && task.state === 'running') {
      setSweepKey(Date.now())
    }
    prevState.current = task.state
  }, [task.state])
  useEffect(() => {
    if (!sweepKey) return
    const timer = window.setTimeout(() => setSweepKey(0), 950)
    return () => window.clearTimeout(timer)
  }, [sweepKey])

  const stop = async (event: MouseEvent) => {
    event.stopPropagation()
    try {
      await tasksApi.stop(task.id)
    } catch {
      /* 任务已结束时后端返回 400，属正常，交给事件流刷新状态 */
    }
  }

  const cloneToConfig = (event: MouseEvent) => {
    event.stopPropagation()
    updateConfig({
      platform: task.platform,
      crawler_type: task.crawler_type,
      ...(task.crawler_type === 'search' ? { keywords: task.keyword } : {}),
    })
    setConfigCollapsed(false)
    toast.success(`已回填 ${task.id} 的平台 / 模式 / 关键词，可按需调整后启动新任务`)
  }

  return (
    <div
      onClick={() => setFocused(task.id)}
      className={`group relative flex cursor-pointer flex-col gap-2.5 rounded-xl border bg-cyber-bg-panel p-3 transition-colors ${
        isLive ? 'card-scan cyber-live-card' : 'card-scan card-scan-idle'
      } ${
        focused
          ? 'border-cyber-neon-cyan/45'
          : 'border-cyber-border-subtle hover:border-cyber-neon-cyan/25'
      }`}
    >
      {/* 平台色左边条：7 个平台一眼区分 */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-2.5 left-0 w-[3px] rounded-r-full ${platform.dot} ${
          isLive ? `${platform.glow} opacity-100` : 'opacity-60'
        }`}
      />
      {sweepKey > 0 && <span key={sweepKey} aria-hidden className="scan-sweep pointer-events-none absolute inset-0 rounded-xl" />}

      {/* 头部：平台 / 任务号 / 状态 */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${platform.chip}`}>
            {platform.label}
          </span>
          <span className="truncate font-mono text-[11px] text-cyber-text-muted">{task.id}</span>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] ring-1 ring-inset ${state.chip}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} />
            {state.label}
          </span>
          <select
            value=""
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const fmt = e.target.value as 'md' | 'xlsx' | 'json'
              if (fmt) void downloadUrl(tasksApi.exportUrl(task.id, fmt), `${task.id}_报告.${fmt}`)
            }}
            title="导出这个任务的报告（含事件时间线与风控异常）"
            className="h-7 cursor-pointer rounded-md border border-cyber-border-subtle bg-cyber-bg-tertiary px-1.5 text-[11px] text-cyber-text-secondary outline-none transition-colors hover:border-cyber-neon-cyan/40 hover:text-cyber-neon-cyan focus:border-cyber-neon-cyan/60"
          >
            <option value="">报告</option>
            <option value="md">Markdown</option>
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="json">JSON</option>
          </select>
          <button
            onClick={cloneToConfig}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-cyber-text-muted transition-colors hover:bg-cyber-bg-tertiary hover:text-cyber-neon-cyan"
            title="把该任务的平台 / 模式 / 关键词回填到配置区，再跑一次"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          {active && (
            <button
              onClick={stop}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-cyber-text-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
              title="停止这个任务（保留已抓数据）"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          )}
        </div>
      </div>

      {/* 正在爬什么 */}
      <div className="flex items-start gap-2.5">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="truncate text-[13px] font-medium text-cyber-text-primary" title={task.keyword || undefined}>
            {task.keyword || '（未设置关键词）'}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-cyber-text-muted">
            <span>第 {task.page || 1} 页</span>
            <span className="text-cyber-border-default">·</span>
            <span className="tabular-nums">内容 {task.items}</span>
            <span className="tabular-nums">评论 {task.comments}</span>
            {task.failed > 0 && <span className="tabular-nums text-rose-500">失败 {task.failed}</span>}
            {task.risk_hits > 0 && <span className="tabular-nums text-amber-500">风控 {task.risk_hits}</span>}
            <span className="tabular-nums text-cyber-text-muted/80">
              {formatElapsed(task.started_at, task.ended_at, nowMs)}
            </span>
          </div>
        </div>

        {/* 缩略现场：看得见它在动，比进度条更可信 */}
        <div
          className="relative h-[46px] w-[72px] flex-shrink-0 overflow-hidden rounded-md border border-cyber-border-subtle bg-cyber-bg-tertiary"
          title={frame ? '实时画面（点击看大图）' : '暂无画面'}
        >
          {frame ? (
            <img src={frame.src} alt={`${task.id} 现场画面`} className="h-full w-full object-cover object-top" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-cyber-text-muted">
              <MonitorPlay className="h-3.5 w-3.5" />
            </span>
          )}
          {needsLogin && (
            <span className="absolute inset-x-0 bottom-0 bg-amber-500/90 py-[1px] text-center text-[9px] font-medium text-white">
              待扫码
            </span>
          )}
        </div>
      </div>

      {/* 进度条：暗色下运行中带平台色微光 */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-cyber-bg-tertiary">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${
            task.state === 'failed' ? 'bg-rose-500' : task.state === 'aborted' ? 'bg-amber-500' : platform.bar
          } ${isLive ? platform.glow : ''}`}
          style={{ width: `${Math.max(2, Math.min(100, task.progress))}%` }}
        />
      </div>

      {/* 正在做什么 */}
      <div className="flex items-center gap-1.5 text-[11px] leading-snug text-cyber-text-secondary">
        <Focus className="h-3 w-3 flex-shrink-0 text-cyber-text-muted" />
        <span className="truncate" title={task.error || task.last_action}>
          {task.error || task.last_action || '等待输出…'}
        </span>
      </div>
    </div>
  )
}
