import { cn } from '@/lib/utils'
import type { LogEntry } from '@/types/crawler'

interface TerminalLineProps {
  log: LogEntry
}

const levelConfig: Record<string, { text: string; badge: string; label: string }> = {
  info: {
    text: 'text-slate-300',
    badge: 'bg-sky-400/10 text-sky-300 ring-sky-400/20',
    label: 'INFO',
  },
  success: {
    text: 'text-emerald-200',
    badge: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/20',
    label: 'OK',
  },
  warning: {
    text: 'text-amber-200',
    badge: 'bg-amber-400/10 text-amber-300 ring-amber-400/20',
    label: 'WARN',
  },
  error: {
    text: 'text-rose-200',
    badge: 'bg-rose-400/10 text-rose-300 ring-rose-400/20',
    label: 'ERR',
  },
  debug: {
    text: 'text-slate-400',
    badge: 'bg-white/[0.05] text-slate-400 ring-white/10',
    label: 'DBG',
  },
}

export function TerminalLine({ log }: TerminalLineProps) {
  const config = levelConfig[log.level] || levelConfig.info

  return (
    <div className="group -mx-2 flex items-start gap-2.5 rounded-lg px-2 py-1 text-[12px] leading-relaxed transition-colors hover:bg-white/[0.04]">
      {/* Timestamp */}
      <span className="flex-shrink-0 font-mono text-slate-500 opacity-70 transition-opacity group-hover:opacity-100">
        {log.timestamp}
      </span>

      {/* Level badge */}
      <span
        className={cn(
          'mt-[1px] flex-shrink-0 rounded-md px-1.5 py-px text-[10px] font-semibold tracking-wide ring-1 ring-inset',
          config.badge
        )}
      >
        {config.label}
      </span>

      {/* Message */}
      <span className={cn('min-w-0 break-words font-mono text-slate-300', config.text)}>
        {log.message}
      </span>
    </div>
  )
}
