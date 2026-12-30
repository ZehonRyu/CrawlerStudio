import { Layers, ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useCrawlerStore } from '@/store/crawlerStore'
import { useCrawlerStatus } from '@/hooks/useCrawler'
import { LanguageSwitch } from './LanguageSwitch'
import { ThemeToggle } from './ThemeToggle'

interface SidebarProps {
  onShowDisclaimer?: () => void
}

export function Sidebar({ onShowDisclaimer }: SidebarProps) {
  const { t } = useTranslation()
  const status = useCrawlerStore((state) => state.status)

  // Poll status
  useCrawlerStatus()

  const isRunning = status === 'running'

  return (
    <header className="relative z-20 flex h-16 shrink-0 items-center border-b border-cyber-border-subtle/70 bg-cyber-bg-primary/70 backdrop-blur-xl">
      {/* Dark only: faint horizon line under the top bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-px bg-gradient-to-r from-transparent via-cyber-neon-cyan/50 to-transparent dark:block" />
      <div className="mx-auto flex h-full w-full max-w-[1480px] items-center justify-between gap-3 px-4 md:px-7">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/25 dark:shadow-[0_0_22px_-4px_rgb(129_140_248_/_0.7)]">
            <Layers className="h-[18px] w-[18px]" />
          </div>
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[15px] font-semibold tracking-tight text-cyber-text-primary">
              {t('sidebar.title')}
            </span>
            <span className="hidden truncate text-[11px] text-cyber-text-muted sm:block">
              {t('sidebar.subtitle')}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {isRunning ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-cyber-neon-green/25 bg-cyber-neon-green/10 px-3 py-1 text-xs font-medium text-cyber-neon-green">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyber-neon-green opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-cyber-neon-green" />
              </span>
              {t('status.running')}
            </span>
          ) : (
            <span className="hidden items-center gap-2 rounded-full border border-cyber-border-subtle bg-cyber-bg-panel/70 px-3 py-1 text-xs font-medium text-cyber-text-secondary sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-cyber-text-muted/60" />
              {t('status.idle')}
            </span>
          )}

          <button
            onClick={onShowDisclaimer}
            title={t('sidebar.disclaimer')}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-cyber-border-subtle bg-cyber-bg-panel/70 px-3 text-xs font-medium text-cyber-text-secondary transition-colors hover:border-cyber-neon-cyan/40 hover:text-cyber-neon-cyan"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t('sidebar.license')}</span>
          </button>

          <div className="mx-1 hidden h-5 w-px bg-cyber-border-subtle sm:block" />

          <ThemeToggle />
          <LanguageSwitch />
        </div>
      </div>
    </header>
  )
}
