import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CircleCheck,
  ChevronDown,
  ChevronRight,
  Info,
  ListFilter,
  LogIn,
  MessageSquare,
  ScrollText,
  Search,
  ShieldAlert,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useTaskStore } from '@/store/taskStore'
import { useUiStore } from '@/store/uiStore'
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
  const order = useTaskStore((s) => s.order)
  const setFocused = useTaskStore((s) => s.setFocused)
  const setView = useUiStore((s) => s.setView)

  const [filter, setFilter] = useState<'all' | 'ok' | 'warn'>('all')
  const [query, setQuery] = useState('')
  const [taskFilter, setTaskFilter] = useState('all')
  const [expanded, setExpanded] = useState<string | null>(null)

  const rows = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return [...events].reverse().filter((event) => {
      if (filter === 'ok' && !(event.kind === 'item' || event.kind === 'comment')) return false
      if (filter === 'warn' && !(event.kind === 'risk' || (event.kind === 'error' && event.data.level === 'error'))) return false
      if (taskFilter !== 'all' && event.task_id !== taskFilter) return false
      if (keyword) {
        const haystack = [
          event.task_id,
          KIND_META[event.kind]?.label ?? event.kind,
          eventText(event),
          JSON.stringify(event.data ?? {}),
        ].join(' ').toLowerCase()
        if (!haystack.includes(keyword)) return false
      }
      return true
    })
  }, [events, filter, taskFilter, query])

  return (
    <section className="cyber-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-cyber-border-subtle bg-cyber-bg-panel">
      <header className="flex flex-shrink-0 flex-col gap-1.5 border-b border-cyber-border-subtle px-3 py-2">
        <div className="flex items-center justify-between gap-2">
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
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-cyber-text-muted" />
            <input
              id="event-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索事件内容、任务号… (/)"
              className="h-6 w-full rounded-md border border-cyber-border-subtle bg-cyber-bg-tertiary pl-6 pr-5 text-[11px] text-cyber-text-primary outline-none placeholder:text-cyber-text-muted focus:border-cyber-neon-cyan/60"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-cyber-text-muted hover:text-cyber-text-primary"
                title="清空搜索"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          {order.length > 0 && (
            <select
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value)}
              className="h-6 max-w-[92px] rounded-md border border-cyber-border-subtle bg-cyber-bg-tertiary px-1 text-[10px] text-cyber-text-secondary outline-none focus:border-cyber-neon-cyan/60"
              title="按任务筛选事件"
            >
              <option value="all">全部任务</option>
              {order.map((id) => (
                <option key={id} value={id}>{id}</option>
              ))}
            </select>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {rows.length === 0 ? (
          <div className="flex h-full min-h-[160px] items-center justify-center px-6 text-center text-[11px] leading-relaxed text-cyber-text-muted">
            {query || taskFilter !== 'all' || filter !== 'all'
              ? '没有符合条件的事件，试试放宽筛选条件。'
              : '任务跑起来后，这里会一条条出现它在做什么：\n抓到内容、抓到评论、翻页、随机间隔、扫码、风控、异常。'}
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
              const key = `${event.task_id}-${event.seq}`
              const isOpen = expanded === key
              const text = eventText(event)
              return (
                <li key={key}>
                  <div className="flex items-start">
                    <button
                      onClick={() => {
                        setFocused(event.task_id)
                        setExpanded(isOpen ? null : key)
                      }}
                      className="flex min-w-0 flex-1 items-start gap-1.5 px-2 py-1.5 text-left transition-colors hover:bg-cyber-bg-tertiary/60"
                      title={`${event.scope || meta.label} · #${event.seq}（点击展开详情）`}
                    >
                      <span
                        aria-hidden
                        className={`w-[2px] flex-shrink-0 self-stretch rounded-full ${platform.dot} opacity-65`}
                      />
                      {isOpen ? (
                        <ChevronDown className="mt-[3px] h-3 w-3 flex-shrink-0 text-cyber-text-muted" />
                      ) : (
                        <ChevronRight className="mt-[3px] h-3 w-3 flex-shrink-0 text-cyber-text-muted/60" />
                      )}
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
                          {text.slice(0, 220)}
                        </p>
                      </div>
                    </button>
                  </div>
                  {isOpen && (
                    <div className="space-y-1.5 border-t border-cyber-border-subtle/60 bg-cyber-bg-tertiary/50 px-3 py-2 text-[10.5px]">
                      <p className="break-words text-cyber-text-primary">{text || '（无文本内容）'}</p>
                      <pre className="max-h-28 overflow-auto rounded bg-cyber-bg-panel p-1.5 font-mono text-[10px] leading-relaxed text-cyber-text-muted">
                        {JSON.stringify(event.data ?? {}, null, 2).slice(0, 1200)}
                      </pre>
                      <button
                        onClick={() => setView('raw')}
                        className="inline-flex items-center gap-1 text-[10px] text-cyber-neon-cyan hover:underline"
                      >
                        <ScrollText className="h-3 w-3" />
                        查看原始日志（快捷键 2）
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <footer className="flex flex-shrink-0 items-center gap-1.5 border-t border-cyber-border-subtle px-3 py-1.5 text-[10px] text-cyber-text-muted">
        <AlertTriangle className="h-3 w-3" />
        点条目可展开详情并把现场画面切到对应任务
      </footer>
    </section>
  )
}
