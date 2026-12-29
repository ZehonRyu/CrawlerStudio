/**
 * 指挥舱用到的展示常量与小工具。
 * 类名全部写成静态字符串，避免 Tailwind 摇树漏掉。
 */

export const PLATFORM_META: Record<string, { label: string; chip: string; bar: string }> = {
  xhs: {
    label: '小红书',
    chip: 'ring-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-300',
    bar: 'bg-rose-500',
  },
  dy: {
    label: '抖音',
    chip: 'ring-slate-500/25 bg-slate-500/10 text-slate-700 dark:text-slate-200',
    bar: 'bg-slate-500 dark:bg-slate-300',
  },
  ks: {
    label: '快手',
    chip: 'ring-orange-500/25 bg-orange-500/10 text-orange-600 dark:text-orange-300',
    bar: 'bg-orange-500',
  },
  bili: {
    label: 'B站',
    chip: 'ring-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-300',
    bar: 'bg-sky-500',
  },
  wb: {
    label: '微博',
    chip: 'ring-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-300',
    bar: 'bg-amber-500',
  },
  tieba: {
    label: '贴吧',
    chip: 'ring-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-300',
    bar: 'bg-blue-500',
  },
  zhihu: {
    label: '知乎',
    chip: 'ring-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300',
    bar: 'bg-indigo-500',
  },
}

export function platformMeta(platform: string) {
  return (
    PLATFORM_META[platform] ?? {
      label: platform.toUpperCase(),
      chip: 'ring-cyber-border-default bg-cyber-bg-tertiary text-cyber-text-secondary',
      bar: 'bg-cyber-text-muted',
    }
  )
}

export type StateMeta = {
  label: string
  chip: string
  dot: string
}

export const STATE_META: Record<string, StateMeta> = {
  queued: {
    label: '排队中',
    chip: 'ring-cyber-border-default bg-cyber-bg-tertiary text-cyber-text-secondary',
    dot: 'bg-cyber-text-muted',
  },
  running: {
    label: '运行中',
    chip: 'ring-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    dot: 'bg-emerald-500',
  },
  stopping: {
    label: '停止中',
    chip: 'ring-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  done: {
    label: '已完成',
    chip: 'ring-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300',
    dot: 'bg-indigo-500',
  },
  failed: {
    label: '失败',
    chip: 'ring-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400',
    dot: 'bg-rose-500',
  },
  aborted: {
    label: '风控中止',
    chip: 'ring-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
}

export function stateMeta(state: string): StateMeta {
  return (
    STATE_META[state] ?? {
      label: state,
      chip: 'ring-cyber-border-default bg-cyber-bg-tertiary text-cyber-text-secondary',
      dot: 'bg-cyber-text-muted',
    }
  )
}

export function formatClock(ts?: number | null) {
  if (!ts) return '--:--:--'
  const d = new Date(ts * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function formatElapsed(startedAt?: number | null, endedAt?: number | null, nowMs = Date.now()) {
  if (!startedAt) return '—'
  const end = endedAt ? endedAt * 1000 : nowMs
  return formatSeconds(Math.floor((end - startedAt * 1000) / 1000))
}

export function formatSeconds(sec: number) {
  const total = Math.max(0, sec)
  const m = Math.floor(total / 60)
  const s = total % 60
  if (m >= 60) {
    const h = Math.floor(m / 60)
    return `${h}h${String(m % 60).padStart(2, '0')}m`
  }
  return `${m}:${String(s).padStart(2, '0')}`
}
