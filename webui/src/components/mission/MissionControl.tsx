import { useEffect, useState } from 'react'
import { LayoutGrid, RefreshCw, ScrollText } from 'lucide-react'
import { Terminal } from '@/components/console/Terminal'
import { useTaskStream } from '@/hooks/useTaskStream'
import { tasksApi } from '@/lib/api'
import { useTaskStore } from '@/store/taskStore'
import { StatBar } from './StatBar'
import { TaskMatrix } from './TaskMatrix'
import { LiveView } from './LiveView'
import { EventFeed } from './EventFeed'

type View = 'console' | 'raw'

/**
 * 任务指挥舱：一屏之内回答三个问题
 *   1. 现在有几个任务在跑、各自成功/失败/风控多少？（顶部统计 + 任务卡片）
 *   2. 每个任务此刻在浏览器里到底在看什么？（现场画面 + 卡片缩略图）
 *   3. 刚刚发生了什么、为什么停？（事件流 + 原始日志）
 */
export function MissionControl() {
  useTaskStream()

  const [view, setView] = useState<View>('console')
  const applySnapshot = useTaskStore((s) => s.applySnapshot)

  const resync = async () => {
    try {
      const [{ data: tasks }, { data: gate }] = await Promise.all([
        tasksApi.list(),
        tasksApi.getGate(),
      ])
      applySnapshot(tasks, gate.gate)
    } catch {
      /* 后端还没起来时不打扰用户，WS 会自己重连 */
    }
  }

  useEffect(() => {
    void resync()
    // 兜底轮询：WS 只发增量，卡片上的进度/页码用 REST 定期校准（3s 一次，成本可忽略）
    const timer = setInterval(() => void resync(), 3000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="flex min-h-0 flex-col gap-3 h-[calc(100vh-250px)] min-h-[520px]">
      <div className="flex flex-shrink-0 items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-cyber-border-subtle bg-cyber-bg-panel p-0.5">
          <button
            onClick={() => setView('console')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
              view === 'console'
                ? 'bg-cyber-neon-cyan/12 text-cyber-neon-cyan'
                : 'text-cyber-text-muted hover:text-cyber-text-primary'
            }`}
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
          >
            <ScrollText className="h-3.5 w-3.5" />
            原始日志
          </button>
        </div>

        <button
          onClick={() => void resync()}
          className="inline-flex items-center gap-1.5 rounded-md border border-cyber-border-subtle bg-cyber-bg-panel px-2 py-1 text-[11px] text-cyber-text-secondary transition-colors hover:border-cyber-neon-cyan/35 hover:text-cyber-neon-cyan"
          title="按 REST 重新拉一次任务列表与并发闸门（WS 断线时用）"
        >
          <RefreshCw className="h-3 w-3" />
          重新同步
        </button>
      </div>

      {view === 'raw' ? (
        <Terminal />
      ) : (
        <>
          <StatBar />
          <div className="grid min-h-0 flex-1 grid-rows-1 gap-3 overflow-hidden xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_minmax(0,320px)]">
            <TaskMatrix />
            <LiveView />
            <EventFeed />
          </div>
        </>
      )}
    </div>
  )
}
