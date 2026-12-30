import { useEffect, useState } from 'react'
import { Activity, CircleCheck, CircleSlash, Gauge, Loader2, ShieldAlert, Wifi, WifiOff } from 'lucide-react'
import { useTaskStore } from '@/store/taskStore'
import { tasksApi } from '@/lib/api'
import { formatSeconds } from '@/lib/mission'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'

/** 时钟：让"已运行时长"每秒都在动，而不是等状态刷新 */
function useTicker(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(timer)
  }, [ms])
  return now
}

function Stat(props: {
  icon: typeof Activity
  label: string
  value: string | number
  animate?: boolean
  tone?: string
  hint?: string
}) {
  const { icon: Icon, label, value, animate, tone = 'text-cyber-text-primary', hint } = props
  return (
    <div className="flex items-center gap-2.5 px-3 py-1.5" title={hint}>
      <Icon className="h-3.5 w-3.5 text-cyber-text-muted" />
      <div className="leading-tight">
        <div className={`text-[13px] font-semibold tabular-nums ${tone}`}>
          {animate && typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
        </div>
        <div className="text-[10px] text-cyber-text-muted">{label}</div>
      </div>
    </div>
  )
}

export function StatBar() {
  const tasks = useTaskStore((s) => s.tasks)
  const order = useTaskStore((s) => s.order)
  const gate = useTaskStore((s) => s.gate)
  const connected = useTaskStore((s) => s.connected)
  const setGate = useTaskStore((s) => s.setGate)
  const now = useTicker()

  const list = order.map((id) => tasks[id]).filter(Boolean)
  const running = list.filter((t) => t.state === 'running')
  const queued = list.filter((t) => t.state === 'queued')
  const items = list.reduce((sum, t) => sum + t.items, 0)
  const comments = list.reduce((sum, t) => sum + t.comments, 0)
  const failed = list.reduce((sum, t) => sum + t.failed, 0)
  const risks = list.reduce((sum, t) => sum + t.risk_hits, 0)
  const elapsed = running.length
    ? Math.max(...running.map((t) => Math.floor(now / 1000 - (t.started_at ?? 0))))
    : 0

  const changeGate = async (value: number) => {
    const next = Math.max(1, Math.min(4, value))
    setGate(next)
    try {
      await tasksApi.setGate(next)
    } catch {
      /* 闸门修改失败不打断使用，下一次快照会纠正 */
    }
  }

  return (
    <div className="cyber-panel flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyber-border-subtle bg-cyber-bg-panel px-2 py-1">
      <div className="flex flex-wrap items-center divide-x divide-cyber-border-subtle">
        <Stat icon={Activity} label="运行 / 闸门" value={`${running.length} / ${gate}`} tone="text-cyber-neon-green glow-text-green" />
        <Stat icon={Loader2} label="排队" value={queued.length} animate />
        <Stat icon={CircleCheck} label="已采集" value={items} animate tone="text-cyber-text-primary" hint="各任务累计抓取的内容条数" />
        <Stat icon={CircleCheck} label="评论" value={comments} animate />
        <Stat icon={CircleSlash} label="失败" value={failed} animate tone={failed ? 'text-rose-500' : undefined} />
        <Stat icon={ShieldAlert} label="风控" value={risks} animate tone={risks ? 'text-amber-500' : undefined} />
        <Stat icon={Gauge} label="最长运行" value={running.length ? formatSeconds(elapsed) : '—'} />
      </div>

      <div className="flex items-center gap-2 pr-1">
        <div className="flex items-center gap-1 rounded-lg border border-cyber-border-subtle bg-cyber-bg-tertiary px-1.5 py-1">
          <span className="px-1 text-[10px] text-cyber-text-muted">并发</span>
          {[1, 2, 3, 4].map((n) => (
            <button
              key={n}
              onClick={() => changeGate(n)}
              className={`h-5 w-5 rounded text-[11px] font-medium tabular-nums transition-colors ${
                gate === n
                  ? 'bg-cyber-neon-cyan/15 text-cyber-neon-cyan'
                  : 'text-cyber-text-muted hover:bg-cyber-bg-panel hover:text-cyber-text-primary'
              }`}
              title={`同时最多跑 ${n} 个任务（越大越容易被平台风控）`}
            >
              {n}
            </button>
          ))}
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
            connected
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : 'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400'
          }`}
        >
          {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          {connected ? '事件流已连接' : '重连中'}
        </span>
      </div>
    </div>
  )
}
