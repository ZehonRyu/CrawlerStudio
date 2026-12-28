import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronUp, Trash2, RefreshCw, Terminal as TerminalIcon } from 'lucide-react'
import { TerminalLine } from './TerminalLine'
import { useCrawlerStore } from '@/store/crawlerStore'
import { Button } from '@/components/ui/button'
import { DataExplorerDialog } from '@/components/data/DataExplorerDialog'

export function Terminal() {
  const { t } = useTranslation('terminal')
  const [isCollapsed, setIsCollapsed] = useState(false)
  const logs = useCrawlerStore((state) => state.logs)
  const clearLogs = useCrawlerStore((state) => state.clearLogs)
  const restoreLogs = useCrawlerStore((state) => state.restoreLogs)
  const clearedAfterLogId = useCrawlerStore((state) => state.clearedAfterLogId)
  const status = useCrawlerStore((state) => state.status)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Auto scroll to bottom
  useEffect(() => {
    if (scrollRef.current && !isCollapsed) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [logs, isCollapsed])

  const actionButtonClass =
    'h-8 w-8 rounded-lg p-0 text-slate-400 transition-colors hover:bg-white/[0.07] hover:text-slate-100 disabled:opacity-30'

  return (
    <div
      className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0B1020] shadow-[0_24px_60px_-28px_rgba(2,6,23,0.65)] transition-all duration-300 ${
        isCollapsed ? '!min-h-0 flex-none' : ''
      }`}
    >
      {/* Terminal Header */}
      <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-white/[0.02] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#f87171]/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#34d399]/70" />
          </div>
          <span className="text-[13px] font-medium text-slate-200">
            {t('header.title')}
          </span>
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-slate-400">
            {t('header.entries', { count: logs.length })}
          </span>
          {status === 'running' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              {t('header.active')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Data Explorer */}
          <DataExplorerDialog />

          {/* Restore logs - 只在有清除标记时显示 */}
          {clearedAfterLogId !== null && (
            <Button
              variant="ghost"
              size="sm"
              onClick={restoreLogs}
              className={actionButtonClass}
              title={t('header.restore')}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          )}

          {/* Clear logs */}
          <Button
            variant="ghost"
            size="sm"
            onClick={clearLogs}
            disabled={logs.length === 0}
            className={`${actionButtonClass} hover:!bg-rose-400/10 hover:!text-rose-300`}
            title={t('header.clear')}
          >
            <Trash2 className="h-4 w-4" />
          </Button>

          {/* Collapse toggle */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className={actionButtonClass}
          >
            {isCollapsed ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Terminal Content - only show when not collapsed */}
      {!isCollapsed && (
        <>
          <div
            ref={scrollRef}
            className="terminal-scroll min-h-0 flex-1 overflow-auto bg-[#0B1020] p-5 font-mono text-[13px]"
          >
            {logs.length === 0 ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.04] text-slate-300">
                  <TerminalIcon className="h-5 w-5" />
                </div>
                <p className="text-[14px] font-medium text-slate-200">{t('empty.title')}</p>
                <p className="mt-1 max-w-md text-[12px] leading-relaxed text-slate-400">
                  {t('empty.hint')}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-400">
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1">
                    01 · {t('empty.step1')}
                  </span>
                  <span className="text-slate-600">→</span>
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1">
                    02 · {t('empty.step2')}
                  </span>
                  <span className="text-slate-600">→</span>
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1">
                    03 · {t('empty.step3')}
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                {logs.map((log) => (
                  <TerminalLine key={log.id} log={log} />
                ))}
              </div>
            )}

            {/* Active Cursor */}
            {status === 'running' && (
              <div className="mt-4 flex items-center gap-2 text-[12px]">
                <span className="text-indigo-300">❯</span>
                <span className="h-4 w-1.5 animate-pulse rounded-sm bg-indigo-300/80" />
              </div>
            )}
          </div>

          {/* Terminal Footer */}
          <div className="flex flex-shrink-0 items-center justify-between border-t border-white/[0.06] bg-white/[0.02] px-4 py-2 text-[11px] text-slate-500">
            <div className="flex items-center gap-2">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  status === 'running'
                    ? 'bg-emerald-400'
                    : status === 'error'
                      ? 'bg-rose-400'
                      : 'bg-slate-600'
                }`}
              />
              <span className="tracking-wide">
                {status === 'running' ? t('footer.running') : t('footer.awaiting')}
              </span>
            </div>
            <span className="font-mono text-slate-600">localhost:8080</span>
          </div>
        </>
      )}
    </div>
  )
}
