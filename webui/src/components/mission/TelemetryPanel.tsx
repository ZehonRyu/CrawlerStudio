import { useEffect, useMemo, useState } from 'react'
import { Activity, ChevronDown, ChevronUp, GitCommitHorizontal, Radio } from 'lucide-react'
import { useTaskStore } from '@/store/taskStore'
import { useUiStore } from '@/store/uiStore'
import { formatClock, platformMeta } from '@/lib/mission'
import type { CrawlerEvent } from '@/types/crawler'

type Range = '2m' | '10m' | 'all'

const RANGES: Record<Range, { label: string; seconds: number; buckets: number }> = {
  '2m': { label: '2 分钟', seconds: 120, buckets: 24 },
  '10m': { label: '10 分钟', seconds: 600, buckets: 30 },
  all: { label: '全部', seconds: 0, buckets: 36 },
}

const BUCKET_STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600]

function niceBucket(spanSeconds: number): number {
  const raw = spanSeconds / 36
  return BUCKET_STEPS.find((s) => s >= raw) ?? 3600
}

function isRiskLike(e: CrawlerEvent): boolean {
  return e.kind === 'risk' || (e.kind === 'error' && e.data.level === 'error')
}

function eventNote(e: CrawlerEvent): string {
  const d = e.data ?? {}
  switch (e.kind) {
    case 'risk':
      return `风控 · ${String(d.marker ?? '')} ${String(d.message ?? '')}`.trim()
    case 'error':
      return `异常 · ${String(d.message ?? '')}`
    case 'login':
      return d.status === 'need_qr' ? '等待扫码登录' : '登录成功'
    case 'progress':
      return d.page ? `翻到第 ${d.page} 页` : '进度更新'
    case 'state':
      return String(d.message ?? d.state ?? '')
    default:
      return e.kind
  }
}

/* ============================ 吞吐曲线 ============================ */

const W = 720
const H = 82
const PAD_L = 8
const PAD_R = 712
const PAD_T = 10
const PAD_B = 66

function ThroughputChart({ range }: { range: Range }) {
  const events = useTaskStore((s) => s.events)
  const [nowSec, setNowSec] = useState(() => Date.now() / 1000)

  useEffect(() => {
    const timer = setInterval(() => setNowSec(Date.now() / 1000), 5000)
    return () => clearInterval(timer)
  }, [])

  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const model = useMemo(() => {
    const relevant = events.filter(
      (e) => e.kind === 'item' || e.kind === 'comment' || isRiskLike(e)
    )
    if (relevant.length === 0) return null

    const first = Math.min(...relevant.map((e) => e.ts))
    const last = Math.max(...relevant.map((e) => e.ts))
    const end = Math.max(nowSec, last + 1)
    let start: number
    let bucketSec: number
    let count: number

    if (range === 'all') {
      bucketSec = niceBucket(Math.max(60, end - first))
      count = Math.max(12, Math.min(40, Math.ceil((end - first) / bucketSec)))
      start = end - count * bucketSec
    } else {
      const cfg = RANGES[range]
      start = end - cfg.seconds
      bucketSec = cfg.seconds / cfg.buckets
      count = cfg.buckets
    }

    const items = new Array<number>(count).fill(0)
    const comments = new Array<number>(count).fill(0)
    const risks = new Array<number>(count).fill(0)
    for (const e of relevant) {
      const idx = Math.floor((e.ts - start) / bucketSec)
      if (idx < 0 || idx >= count) continue
      if (e.kind === 'item') items[idx] += 1
      else if (e.kind === 'comment') comments[idx] += 1
      else risks[idx] += 1
    }

    const toRate = (arr: number[]) => arr.map((v) => (v / bucketSec) * 60)
    return {
      itemsRate: toRate(items),
      commentsRate: toRate(comments),
      items,
      comments,
      risks,
      start,
      end,
      bucketSec,
      count,
      currentRate: toRate(items).slice(-3).reduce((a, b) => a + b, 0) / 3,
      peakRate: Math.max(...toRate(items)),
      riskTotal: risks.reduce((a, b) => a + b, 0),
      itemTotal: items.reduce((a, b) => a + b, 0),
      commentTotal: comments.reduce((a, b) => a + b, 0),
    }
  }, [events, range, nowSec])

  if (!model) {
    return (
      <div className="flex h-[54px] items-center justify-center px-6 text-center text-[11px] text-cyber-text-muted">
        任务开始抓到内容 / 评论或触发风控后，这里会实时画出吞吐速率与风控柱（仅使用真实事件）。
      </div>
    )
  }

  const { itemsRate, commentsRate, risks, count, start, bucketSec } = model
  const maxRate = Math.max(2, ...itemsRate, ...commentsRate) * 1.15
  const maxRisk = Math.max(1, ...risks)
  const xAt = (i: number) => PAD_L + ((i + 0.5) * (PAD_R - PAD_L)) / count
  const yRate = (v: number) => PAD_B - (v / maxRate) * (PAD_B - PAD_T)
  const yRisk = (v: number) => PAD_B - (v / maxRisk) * (PAD_B - PAD_T) * 0.72

  const linePath = (arr: number[]) =>
    arr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yRate(v).toFixed(1)}`).join(' ')
  const areaPath = (arr: number[]) =>
    `${linePath(arr)} L ${xAt(count - 1).toFixed(1)} ${PAD_B} L ${xAt(0).toFixed(1)} ${PAD_B} Z`

  const barWidth = Math.max(2, Math.min(9, ((PAD_R - PAD_L) / count) * 0.55))
  const active = hoverIdx !== null ? hoverIdx : count - 1

  return (
    <div className="relative px-1">
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] tabular-nums text-cyber-text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-[#38bdf8] shadow-[0_0_8px_rgb(56_189_248_/_0.7)]" />
          内容 <b className="font-semibold text-cyber-text-primary">{model.currentRate.toFixed(1)}</b>/分
          <span className="text-cyber-text-muted/70">（峰值 {model.peakRate.toFixed(1)}）</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-[#34d399]" />
          评论 <b className="font-semibold text-cyber-text-primary">{model.commentTotal}</b>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-[2px] bg-amber-500/70" />
          风控/异常 <b className="font-semibold text-amber-500">{model.riskTotal}</b>
        </span>
        <span className="ml-auto hidden sm:inline">累计内容 {model.itemTotal} 条 · 悬停曲线看单点读数</span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-[74px] w-full select-none overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const ratio = (e.clientX - rect.left) / rect.width
          setHoverIdx(Math.max(0, Math.min(count - 1, Math.floor(ratio * count))))
        }}
      >
        <defs>
          <linearGradient id="tel-items-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0.33, 0.66, 1].map((p) => (
          <line
            key={p}
            x1={PAD_L}
            x2={PAD_R}
            y1={PAD_B - (PAD_B - PAD_T) * p}
            y2={PAD_B - (PAD_B - PAD_T) * p}
            stroke="currentColor"
            strokeOpacity="0.09"
            strokeDasharray="3 4"
            strokeWidth="1"
          />
        ))}
        <line x1={PAD_L} x2={PAD_R} y1={PAD_B} y2={PAD_B} stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" />

        {risks.map((v, i) =>
          v > 0 ? (
            <rect
              key={i}
              x={xAt(i) - barWidth / 2}
              y={yRisk(v)}
              width={barWidth}
              height={Math.max(2, PAD_B - yRisk(v))}
              rx="1.5"
              fill="#f59e0b"
              fillOpacity={hoverIdx === i ? 0.85 : 0.45}
            />
          ) : null
        )}

        <path d={areaPath(itemsRate)} fill="url(#tel-items-fill)" />
        <path d={linePath(commentsRate)} fill="none" stroke="#34d399" strokeWidth="1.6" strokeLinejoin="round" />
        <path d={linePath(itemsRate)} fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />

        {hoverIdx !== null && (
          <>
            <line
              x1={xAt(hoverIdx)}
              x2={xAt(hoverIdx)}
              y1={PAD_T}
              y2={PAD_B}
              stroke="currentColor"
              strokeOpacity="0.35"
              strokeDasharray="2 2"
            />
            <circle cx={xAt(hoverIdx)} cy={yRate(itemsRate[hoverIdx])} r="3" fill="#38bdf8" />
            <circle cx={xAt(hoverIdx)} cy={yRate(commentsRate[hoverIdx])} r="2.5" fill="#34d399" />
          </>
        )}
        {hoverIdx === null && (
          <circle cx={xAt(active)} cy={yRate(itemsRate[active])} r="3" fill="#38bdf8" className="animate-pulse" />
        )}
      </svg>

      {hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-5 z-10 rounded-md border border-cyber-border-default bg-cyber-bg-elevated px-2 py-1 text-[10px] shadow-lg"
          style={{
            left: `${Math.min(86, Math.max(14, (xAt(hoverIdx) / W) * 100))}%`,
            transform: 'translateX(-50%)',
          }}
        >
          <div className="font-mono text-cyber-text-muted">
            {formatClock(start + hoverIdx * bucketSec)} · {Math.round(bucketSec)}s 桶
          </div>
          <div className="tabular-nums text-[#38bdf8]">内容 {itemsRate[hoverIdx].toFixed(1)}/分（{model.items[hoverIdx]} 条）</div>
          <div className="tabular-nums text-[#34d399]">评论 {commentsRate[hoverIdx].toFixed(1)}/分（{model.comments[hoverIdx]} 条）</div>
          {risks[hoverIdx] > 0 && <div className="tabular-nums text-amber-500">风控/异常 {risks[hoverIdx]} 次</div>}
        </div>
      )}
      <div className="flex justify-between font-mono text-[9px] tabular-nums text-cyber-text-muted/70">
        <span>{formatClock(start)}</span>
        <span>{formatClock(start + (model.end - start) / 2)}</span>
        <span>{formatClock(model.end)}</span>
      </div>
    </div>
  )
}

/* ============================ 任务时间轴 ============================ */

function TimelineLanes() {
  const tasks = useTaskStore((s) => s.tasks)
  const order = useTaskStore((s) => s.order)
  const events = useTaskStore((s) => s.events)
  const focusedTaskId = useTaskStore((s) => s.focusedTaskId)
  const setFocused = useTaskStore((s) => s.setFocused)
  const [nowSec, setNowSec] = useState(() => Date.now() / 1000)

  useEffect(() => {
    const timer = setInterval(() => setNowSec(Date.now() / 1000), 5000)
    return () => clearInterval(timer)
  }, [])

  const model = useMemo(() => {
    const list = order.map((id) => tasks[id]).filter(Boolean)
    if (list.length === 0) return null

    const times: number[] = [nowSec]
    list.forEach((t) => {
      if (t.started_at) times.push(t.started_at)
      if (t.ended_at) times.push(t.ended_at)
    })
    events.forEach((e) => times.push(e.ts))
    const min = Math.min(...times) - 3
    const max = Math.max(...times, min + 60) + 3
    const span = max - min

    const marks = new Map<string, CrawlerEvent[]>()
    const firstEvent = new Map<string, number>()
    for (const e of events) {
      if (!tasks[e.task_id]) continue
      if (!firstEvent.has(e.task_id) || e.ts < (firstEvent.get(e.task_id) ?? Infinity)) {
        firstEvent.set(e.task_id, e.ts)
      }
      const interesting =
        isRiskLike(e) ||
        (e.kind === 'login' && e.data.status === 'need_qr') ||
        (e.kind === 'progress' && Boolean(e.data.page)) ||
        (e.kind === 'state' && ['running', 'done', 'failed', 'aborted'].includes(String(e.data.state ?? '')))
      if (!interesting) continue
      const arr = marks.get(e.task_id) ?? []
      arr.push(e)
      marks.set(e.task_id, arr)
    }
    return { list, min, max, span, marks, firstEvent }
  }, [tasks, order, events, nowSec])

  if (!model) {
    return (
      <div className="flex h-[54px] items-center justify-center px-6 text-center text-[11px] text-cyber-text-muted">
        任务启动后，这里会把每个任务的排队 / 运行区间和扫码、翻页、风控、异常标在一条时间线上。
      </div>
    )
  }

  const { list, min, span, marks, firstEvent } = model
  const pct = (ts: number) => Math.max(0, Math.min(100, ((ts - min) / span) * 100))
  const ticks = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div className="px-1">
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-cyber-text-muted">
        <span>横轴：真实时间 · 泳道：任务生命周期 · 点击泳道可切换现场画面</span>
        <span className="ml-auto hidden items-center gap-2.5 sm:inline-flex">
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-amber-500" />风控</span>
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-rose-500" />异常</span>
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rotate-45 bg-sky-400" />待扫码</span>
          <span className="inline-flex items-center gap-1"><i className="h-2 w-[2px] bg-cyber-text-secondary" />翻页</span>
        </span>
      </div>

      <div className="max-h-[124px] space-y-[3px] overflow-y-auto pr-1">
        {list.map((task) => {
          const platform = platformMeta(task.platform)
          const taskMarks = marks.get(task.id) ?? []
          const start = task.started_at ?? task.ended_at
          const end = task.ended_at ?? nowSec
          const queuedFrom = firstEvent.get(task.id)
          const isFocused = focusedTaskId === task.id
          return (
            <div
              key={task.id}
              onClick={() => setFocused(task.id)}
              className={`flex cursor-pointer items-center gap-2 rounded-md px-1 py-[1px] transition-colors ${
                isFocused ? 'bg-cyber-neon-cyan/10' : 'hover:bg-cyber-bg-tertiary/60'
              }`}
              title={`${task.id} · ${platform.label} · ${task.keyword || '无关键词'}`}
            >
              <div className="flex w-[96px] flex-shrink-0 items-center gap-1.5 truncate">
                <span className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${platform.dot}`} />
                <span className="truncate font-mono text-[10px] text-cyber-text-secondary">{task.id}</span>
              </div>

              <div className="relative h-[19px] min-w-0 flex-1 rounded bg-cyber-bg-tertiary/60">
                {/* 排队段 */}
                {start && queuedFrom && queuedFrom < start && (
                  <div
                    className="absolute top-1/2 h-[3px] -translate-y-1/2 border-t border-dashed border-cyber-text-muted/60"
                    style={{
                      left: `${pct(queuedFrom)}%`,
                      width: `${Math.max(0, pct(start) - pct(queuedFrom))}%`,
                    }}
                  />
                )}
                {/* 运行 / 已结束区间 */}
                {start && (
                  <div
                    className="absolute top-[3px] bottom-[3px] rounded-[3px] border-l-2"
                    style={{
                      left: `${pct(start)}%`,
                      width: `${Math.max(0.8, pct(end) - pct(start))}%`,
                      backgroundColor: `${platform.hex}33`,
                      borderColor: platform.hex,
                    }}
                  />
                )}

                {/* 关键事件打点 */}
                {taskMarks.slice(-60).map((e) => {
                  const left = `${pct(e.ts)}%`
                  let node = null
                  if (isRiskLike(e)) {
                    node = (
                      <span
                        className={`absolute top-1/2 h-[7px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-[1px] ${
                          e.kind === 'error' ? 'bg-rose-500' : 'bg-amber-500'
                        }`}
                        style={{ left }}
                      />
                    )
                  } else if (e.kind === 'login' && e.data.status === 'need_qr') {
                    node = <span className="absolute top-1/2 h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[1px] bg-sky-400" style={{ left }} />
                  } else if (e.kind === 'progress' && e.data.page) {
                    node = <span className="absolute top-[4px] bottom-[4px] w-[1px] -translate-x-1/2 bg-cyber-text-secondary/70" style={{ left }} />
                  } else if (e.kind === 'state' && e.data.state === 'running') {
                    node = <span className="absolute top-1/2 h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400" style={{ left }} />
                  }
                  if (!node) return null
                  return <span key={`${e.task_id}-${e.seq}`} title={`${formatClock(e.ts)} · ${eventNote(e)}`}>{node}</span>
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-1 flex justify-between border-t border-cyber-border-subtle/60 pt-0.5 font-mono text-[9px] tabular-nums text-cyber-text-muted/70">
        {ticks.map((r) => (
          <span key={r}>{formatClock(min + span * r)}</span>
        ))}
      </div>
    </div>
  )
}

/* ============================ 面板外壳 ============================ */

export function TelemetryPanel() {
  const telemetryOpen = useUiStore((s) => s.telemetryOpen)
  const telemetryTab = useUiStore((s) => s.telemetryTab)
  const toggleTelemetry = useUiStore((s) => s.toggleTelemetry)
  const setTelemetryTab = useUiStore((s) => s.setTelemetryTab)
  const [range, setRange] = useState<Range>('10m')

  return (
    <section className="cyber-panel flex-shrink-0 overflow-hidden rounded-xl border border-cyber-border-subtle bg-cyber-bg-panel/80">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-cyber-border-subtle/80 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 text-cyber-neon-cyan" />
          <span className="text-[12px] font-semibold text-cyber-text-primary">实时遥测</span>
          <div className="flex items-center gap-0.5 rounded-md bg-cyber-bg-tertiary p-0.5">
            <button
              onClick={() => setTelemetryTab('throughput')}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] transition-colors ${
                telemetryTab === 'throughput'
                  ? 'bg-cyber-neon-cyan/15 text-cyber-neon-cyan'
                  : 'text-cyber-text-muted hover:text-cyber-text-primary'
              }`}
            >
              <Radio className="h-3 w-3" />
              吞吐曲线
            </button>
            <button
              onClick={() => setTelemetryTab('timeline')}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] transition-colors ${
                telemetryTab === 'timeline'
                  ? 'bg-cyber-neon-cyan/15 text-cyber-neon-cyan'
                  : 'text-cyber-text-muted hover:text-cyber-text-primary'
              }`}
            >
              <GitCommitHorizontal className="h-3 w-3" />
              任务时间轴
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {telemetryOpen && telemetryTab === 'throughput' && (
            <div className="flex items-center gap-0.5 rounded-md bg-cyber-bg-tertiary p-0.5">
              {(Object.keys(RANGES) as Range[]).map((key) => (
                <button
                  key={key}
                  onClick={() => setRange(key)}
                  className={`rounded px-1.5 py-0.5 text-[10px] transition-colors ${
                    range === key
                      ? 'bg-cyber-bg-panel text-cyber-text-primary shadow-sm'
                      : 'text-cyber-text-muted hover:text-cyber-text-secondary'
                  }`}
                >
                  {RANGES[key].label}
                </button>
              ))}
            </div>
          )}
          <button
            onClick={toggleTelemetry}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-cyber-text-muted transition-colors hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary"
            title="展开 / 收起遥测面板（快捷键 T）"
          >
            {telemetryOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {telemetryOpen ? '收起' : '展开'}
            <kbd className="ml-0.5 rounded border border-cyber-border-subtle px-1 font-mono text-[9px]">T</kbd>
          </button>
        </div>
      </header>

      {telemetryOpen && (
        <div className="px-2 py-2">
          {telemetryTab === 'throughput' ? <ThroughputChart range={range} /> : <TimelineLanes />}
        </div>
      )}
    </section>
  )
}
