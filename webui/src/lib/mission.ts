/**
 * 指挥舱用到的展示常量与小工具。
 * 类名全部写成静态字符串，避免 Tailwind 摇树漏掉。
 */

export interface PlatformTheme {
  label: string
  chip: string
  bar: string
  /** 左边条 / 泳道 / 角标共用 */
  edge: string
  dot: string
  /** SVG 图表与泳道使用的真实色值（随平台区分） */
  hex: string
  glow: string
}

export const PLATFORM_META: Record<string, PlatformTheme> = {
  xhs: {
    label: '小红书',
    chip: 'ring-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-300',
    bar: 'bg-rose-500',
    edge: 'border-l-rose-500',
    dot: 'bg-rose-500',
    hex: '#f43f5e',
    glow: 'shadow-[0_0_14px_-4px_rgb(244_63_94_/_0.7)]',
  },
  dy: {
    label: '抖音',
    chip: 'ring-slate-500/25 bg-slate-500/10 text-slate-700 dark:text-slate-200',
    bar: 'bg-slate-500 dark:bg-slate-300',
    edge: 'border-l-slate-500 dark:border-l-slate-300',
    dot: 'bg-slate-600 dark:bg-slate-200',
    hex: '#cbd5e1',
    glow: 'shadow-[0_0_14px_-4px_rgb(203_213_225_/_0.6)]',
  },
  ks: {
    label: '快手',
    chip: 'ring-orange-500/25 bg-orange-500/10 text-orange-600 dark:text-orange-300',
    bar: 'bg-orange-500',
    edge: 'border-l-orange-500',
    dot: 'bg-orange-500',
    hex: '#f97316',
    glow: 'shadow-[0_0_14px_-4px_rgb(249_115_22_/_0.7)]',
  },
  bili: {
    label: 'B站',
    chip: 'ring-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-300',
    bar: 'bg-sky-500',
    edge: 'border-l-sky-500',
    dot: 'bg-sky-500',
    hex: '#0ea5e9',
    glow: 'shadow-[0_0_14px_-4px_rgb(14_165_233_/_0.7)]',
  },
  wb: {
    label: '微博',
    chip: 'ring-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-300',
    bar: 'bg-amber-500',
    edge: 'border-l-amber-500',
    dot: 'bg-amber-500',
    hex: '#f59e0b',
    glow: 'shadow-[0_0_14px_-4px_rgb(245_158_11_/_0.7)]',
  },
  tieba: {
    label: '贴吧',
    chip: 'ring-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-300',
    bar: 'bg-blue-500',
    edge: 'border-l-blue-500',
    dot: 'bg-blue-500',
    hex: '#3b82f6',
    glow: 'shadow-[0_0_14px_-4px_rgb(59_130_246_/_0.7)]',
  },
  zhihu: {
    label: '知乎',
    chip: 'ring-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300',
    bar: 'bg-indigo-500',
    edge: 'border-l-indigo-500',
    dot: 'bg-indigo-500',
    hex: '#6366f1',
    glow: 'shadow-[0_0_14px_-4px_rgb(99_102_241_/_0.7)]',
  },
}

const FALLBACK_META: PlatformTheme = {
  label: '',
  chip: 'ring-cyber-border-default bg-cyber-bg-tertiary text-cyber-text-secondary',
  bar: 'bg-cyber-text-muted',
  edge: 'border-l-cyber-text-muted',
  dot: 'bg-cyber-text-muted',
  hex: '#94a3b8',
  glow: '',
}

export function platformMeta(platform: string): PlatformTheme {
  return PLATFORM_META[platform] ?? { ...FALLBACK_META, label: platform.toUpperCase() }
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
