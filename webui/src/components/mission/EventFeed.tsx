import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CircleCheck,
  Info,
  ListFilter,
  LogIn,
  MessageSquare,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react'
import { useTaskStore } from '@/store/taskStore'
import { platformMeta } from '@/lib/mission'
import type { CrawlerEvent, EventKind } from '@/types/crawler'

const KIND_META: Record<string, { label: string; icon: typeof Info; cls: string }> = {
  item: { label: '抓到', icon: CircleCheck, cls: 'text-emerald-600 dark:text-emerald-400' },
  comment: { label: '评论', icon: MessageSquare, cls: 'text-sky-600 dark:text-sky-400' },
  progress: { label: '进度', icon: Info, cls: 'text-cyber-text-secondary' },
  state: { label: '状态', icon: Info, cls: 'text-indigo-600 dark:text-indigo-300' },
  login: { label: '登录', icon: LogIn, cls: 'text-amber-600 dark:text-amber-400' },
  risk: { label: '风控', icon: ShieldAlert, cls: 'text-amber-600 dark:text-amber-400' },
  error: { label: '异常', icon: TriangleAlert, cls: 'text-rose-600 dark:text-rose-400' },
  log: { label: '日志', icon: Info, cls: 'text-cyber-text-muted' },
}

const FILTERS: { key: 'all' | 'ok' | 'warn'; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'ok', label: '成功' },
  { key: 'warn', label: '失败/风控' },
]

function eventText(event: CrawlerEvent): string {
  const d = event.data ?? {}
  switch (event.kind as EventKind) {
    case 'item':
      return `抓到内容 ${String(d.content_id ?? '')}`.trim()
    case 'comment':
      return `抓到评论 ${String(d.content_id ?? '')}`.trim()
    case 'progress':
      if (d.wait_sec) return `随机间隔 ${d.wait_sec}s（遵守平台节奏）`
      return `${d.keyword ? `关键词「${d.keyword}」` : ''}${d.page ? ` 第 ${d.page} 页` : ''}`.trim()
    case 'state':
      return String(d.message ?? d.state ?? '')
    case 'login':
      return d.status === 'need_qr' ? '等待扫码登录' : '登录成功，继续抓取'
    case 'risk':
      return `${String(d.marker ?? '风控')} · ${String(d.message ?? '')}`.trim()
    case 'error':
      return String(d.message ?? '未知异常')
    default:
      return String(d.message ?? '')
  }
}

export function EventFeed() {
  const events = useTaskStore((s) => s.events)
  const tasks = useTaskStore((s) => s.tasks)
  const setFocused = useTaskStore((s) => s.setFocused)
  const [filter, setFilter] = useState<'all' | 'ok' | 'warn'>('all')

  const rows = useMemo(() => {
    const list = [...events].reverse()
    if (filter === 'all') return list
    if (filter === 'ok') return list.filter((e) => e.kind === 'item' || e.kind === 'comment')
    return list.filter((e) => e.kind === 'risk' || (e.kind === 'error' && e.data.level === 'error'))
  }, [events, filter])

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-cyber-border-subtle bg-cyber-bg-panel">
      <header className="flex flex-shrink-0 items-center justify-between border-b border-cyber-border-subtle px-3 py-2">
        <div className="flex items-center gap-2">
          <ListFilter className="h-3.5 w-3.5 text-cyber-text-muted" />
          <span className="text-[12px] font-semibold text-cyber-text-primary">事件流</span>
          <span className="rounded-md bg-cyber-bg-tertiary px-1.5 py-0.5 text-[10px] tabular-nums text-cyber-text-muted">
            {rows.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`rounded-md px-2 py-0.5 text-[11px] transition-colors ${
                filter === f.key
                  ? 'bg-cyber-neon-cyan/12 text-cyber-neon-cyan'
                  : 'text-cyber-text-muted hover:bg-cyber-bg-tertiary hover:text-cyber-text-secondary'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {rows.length === 0 ? (
          <div className="flex h-full min-h-[160px] items-center justify-center px-6 text-center text-[11px] leading-relaxed text-cyber-text-muted">
            任务跑起来后，这里会一条条出现它在做什么：
            <br />
            抓到内容、抓到评论、翻页、随机间隔、扫码、风控、异常。
          </div>
        ) : (
          <ul className="divide-y divide-cyber-border-subtle/60">
            {rows.map((event) => {
              const meta = KIND_META[event.kind] ?? {
                label: event.kind,
                icon: Info,
                cls: 'text-cyber-text-muted',
              }
              const Icon = meta.icon
              const platform = platformMeta(tasks[event.task_id]?.platform ?? '')
              return (
                <li key={`${event.task_id}-${event.seq}`}>
                  <button
                    onClick={() => setFocused(event.task_id)}
                    className="flex w-full items-start gap-2 px-3 py-1.5 text-left transition-colors hover:bg-cyber-bg-tertiary/60"
                    title={`${event.scope || meta.label} · #${event.seq}`}
                  >
                    <Icon className={`mt-[3px] h-3 w-3 flex-shrink-0 ${meta.cls}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[10px] text-cyber-text-muted">
                        <span className="font-mono">{event.task_id}</span>
                        <span className="text-cyber-border-default">·</span>
                        <span>{platform.label}</span>
                        <span className="text-cyber-border-default">·</span>
                        <span className={`font-medium ${meta.cls}`}>{meta.label}</span>
                        <span className="ml-auto tabular-nums">
                          {new Date(event.ts * 1000).toLocaleTimeString('zh-CN', { hour12: false })}
                        </span>
                      </div>
                      <p
                        className={`mt-0.5 break-words text-[11.5px] leading-snug ${
                          event.kind === 'risk' || event.kind === 'error'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-cyber-text-secondary'
                        }`}
                      >
                        {eventText(event).slice(0, 220)}
                      </p>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <footer className="flex flex-shrink-0 items-center gap-1.5 border-t border-cyber-border-subtle px-3 py-1.5 text-[10px] text-cyber-text-muted">
        <AlertTriangle className="h-3 w-3" />
        点任意一条可把现场画面切到对应任务
      </footer>
    </section>
  )
}
