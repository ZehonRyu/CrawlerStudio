import { useEffect, useRef, useState } from 'react'
import { ArrowRight, LayoutGrid, Maximize2, Minimize2, RefreshCw, ScrollText, Check, SlidersHorizontal } from 'lucide-react'
import { Terminal } from '@/components/console/Terminal'
import { DataExplorerDialog } from '@/components/data/DataExplorerDialog'
import { useTaskStream } from '@/hooks/useTaskStream'
import { tasksApi } from '@/lib/api'
import { useTaskStore } from '@/store/taskStore'
import { useUiStore } from '@/store/uiStore'
import { platformMeta } from '@/lib/mission'
import { StatBar } from './StatBar'
import { TelemetryPanel } from './TelemetryPanel'
import { TaskMatrix } from './TaskMatrix'
import { LiveView } from './LiveView'
import { EventFeed } from './EventFeed'

/** 空状态：没有任务时给一条能照着走的路，而不是三块空面板 */
function EmptyCockpit({ onOpenConfig }: { onOpenConfig: () => void }) {
  const platforms = ['xhs', 'dy', 'bili', 'wb', 'zhihu', 'ks', 'tieba']
  const steps = [
    { n: '1', title: '选平台和采集模式', desc: '搜索 / 详情 / 创作者主页，七选一' },
    { n: '2', title: '填关键词或链接', desc: '回车逐个添加，一次可以挂多个' },
    { n: '3', title: '点「启动新任务」', desc: '超出并发闸门的会自动排队' },
  ]

  return (
    <section className="cyber-panel flex min-h-0 flex-1 flex-col items-center justify-center gap-7 overflow-y-auto rounded-xl border border-cyber-border-subtle bg-cyber-bg-panel/50 px-6 py-10">
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/25">
          <LayoutGrid className="h-6 w-6" />
        </div>
        <h2 className="mt-1 text-[17px] font-semibold tracking-tight text-cyber-text-primary">
          还没有任务
        </h2>
        <p className="max-w-[420px] text-[12.5px] leading-relaxed text-cyber-text-secondary">
          任务跑起来后，这里会实时显示抓到了什么、翻到第几页、有没有撞上风控。
        </p>
      </div>

      <div className="grid w-full max-w-[760px] grid-cols-1 gap-3 sm:grid-cols-3">
        {steps.map((s) => (
          <div
            key={s.n}
            className="flex flex-col gap-1.5 rounded-xl border border-cyber-border-subtle bg-cyber-bg-panel/70 p-3.5"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cyber-neon-cyan/12 text-[11px] font-semibold text-cyber-neon-cyan">
              {s.n}
            </span>
            <p className="text-[12.5px] font-medium text-cyber-text-primary">{s.title}</p>
            <p className="text-[11px] leading-snug text-cyber-text-muted">{s.desc}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {platforms.map((p) => {
          const meta = platformMeta(p)
          return (
            <span
              key={p}
              className={`rounded-md px-2 py-1 text-[11px] font-medium ring-1 ring-inset ${meta.chip}`}
            >
              {meta.label}
            </span>
          )
        })}
      </div>

      <button
        onClick={onOpenConfig}
        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 px-4 py-2 text-[12.5px] font-medium text-white shadow-lg shadow-indigo-500/25 transition-opacity hover:opacity-90"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        打开采集配置
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </section>
  )
}

/**
 * 任务指挥舱：一屏之内回答三个问题
 *   1. 现在有几个任务在跑、各自成功/失败/风控多少？（顶部统计 + 任务卡片）
 *   2. 每个任务此刻在浏览器里到底在看什么？（现场画面 + 卡片缩略图）
 *   3. 刚刚发生了什么、为什么停？（事件流 + 原始日志）
 */
export function MissionControl() {
  useTaskStream()

  const view = useUiStore((s) => s.view)
  const setView = useUiStore((s) => s.setView)
  const focusMode = useUiStore((s) => s.focusMode)
  const toggleFocusMode = useUiStore((s) => s.toggleFocusMode)

  const [synced, setSynced] = useState(false)
  const flashTimer = useRef<number | null>(null)
  const applySnapshot = useTaskStore((s) => s.applySnapshot)
  const order = useTaskStore((s) => s.order)
  const hasTasks = order.length > 0
  const setConfigCollapsed = useUiStore((s) => s.setConfigCollapsed)

  const onOpenConfig = () => {
    setConfigCollapsed(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const resync = async (flash = false) => {
    try {
      const [{ data: tasks }, { data: gate }] = await Promise.all([
        tasksApi.list(),
        tasksApi.getGate(),
      ])
      applySnapshot(tasks, gate.gate)
      if (flash) {
        setSynced(true)
        if (flashTimer.current) window.clearTimeout(flashTimer.current)
        flashTimer.current = window.setTimeout(() => setSynced(false), 1400)
      }
    } catch {
      /* 后端还没起来时不打扰用户，WS 会自己重连 */
    }
  }

  useEffect(() => {
    void resync()
    // 兜底轮询：WS 只发增量，卡片上的进度/页码用 REST 定期校准（3s 一次，成本可忽略）
    const timer = setInterval(() => void resync(), 3000)
    return () => {
      clearInterval(timer)
      if (flashTimer.current) window.clearTimeout(flashTimer.current)
    }
  }, [])

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex flex-shrink-0 items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-cyber-border-subtle bg-cyber-bg-panel p-0.5">
          <button
            onClick={() => setView('console')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
              view === 'console'
                ? 'bg-cyber-neon-cyan/12 text-cyber-neon-cyan'
                : 'text-cyber-text-muted hover:text-cyber-text-primary'
            }`}
            title="快捷键 1"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            任务指挥舱
          </button>
          <button
            onClick={() => setView('raw')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
              view === 'raw'
                ? 'bg-cyber-neon-cyan/12 text-cyber-neon-cyan'
                : 'text-cyber-text-muted hover:text-cyber-text-primary'
            }`}
            title="快捷键 2"
          >
            <ScrollText className="h-3.5 w-3.5" />
            原始日志
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden items-center gap-1 text-[10px] text-cyber-text-muted lg:inline-flex">
            <kbd className="rounded border border-cyber-border-subtle px-1 font-mono">1</kbd>
            <kbd className="rounded border border-cyber-border-subtle px-1 font-mono">2</kbd>
            <kbd className="rounded border border-cyber-border-subtle px-1 font-mono">/</kbd>
            <kbd className="rounded border border-cyber-border-subtle px-1 font-mono">F</kbd>
            <kbd className="rounded border border-cyber-border-subtle px-1 font-mono">T</kbd>
          </span>
          <DataExplorerDialog />
          <button
            onClick={() => void resync(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-cyber-border-subtle bg-cyber-bg-panel px-2 py-1 text-[11px] text-cyber-text-secondary transition-colors hover:border-cyber-neon-cyan/35 hover:text-cyber-neon-cyan"
            title="按 REST 重新拉一次任务列表与并发闸门（WS 断线时用）"
          >
            {synced ? <Check className="h-3 w-3 text-emerald-500" /> : <RefreshCw className="h-3 w-3" />}
            {synced ? '已同步' : '重新同步'}
          </button>
          <button
            onClick={toggleFocusMode}
            className="inline-flex items-center gap-1 rounded-md border border-cyber-border-subtle bg-cyber-bg-panel px-2 py-1 text-[11px] text-cyber-text-secondary transition-colors hover:border-cyber-neon-cyan/35 hover:text-cyber-neon-cyan"
            title={focusMode ? '退出专注模式（F / Esc）' : '专注模式：隐藏配置区，最大化指挥舱（F）'}
          >
            {focusMode ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            <span className="hidden sm:inline">{focusMode ? '退出专注' : '专注'}</span>
          </button>
        </div>
      </div>

      {view === 'raw' ? (
        <Terminal />
      ) : (
        <>
          <StatBar />
          {hasTasks && <TelemetryPanel />}
          {hasTasks ? (
            <div className="grid min-h-0 flex-1 grid-cols-1 auto-rows-[minmax(300px,auto)] gap-3 overflow-y-auto pr-1 lg:grid-cols-2 lg:auto-rows-[minmax(340px,auto)] xl:auto-rows-auto xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_minmax(0,320px)] xl:grid-rows-1 xl:overflow-hidden xl:pr-0">
              <TaskMatrix />
              <LiveView />
              <EventFeed />
            </div>
          ) : (
            <EmptyCockpit onOpenConfig={onOpenConfig} />
          )}
        </>
      )}
    </div>
  )
}
