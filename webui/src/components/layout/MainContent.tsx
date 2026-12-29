import { MissionControl } from '@/components/mission/MissionControl'
import { useLogWebSocket } from '@/hooks/useWebSocket'

export function MainContent() {
  // 原始日志流（用于「原始日志」标签页）
  useLogWebSocket()

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-hidden relative z-10">
      <MissionControl />
    </main>
  )
}
