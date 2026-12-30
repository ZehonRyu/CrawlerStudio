import { useEffect, useState } from 'react'
import { Inbox, Layers } from 'lucide-react'
import { useTaskStore } from '@/store/taskStore'
import { downloadUrl, tasksApi } from '@/lib/api'
import { TaskCard } from './TaskCard'

export function TaskMatrix() {
  const tasks = useTaskStore((s) => s.tasks)
  const order = useTaskStore((s) => s.order)
  const focusedTaskId = useTaskStore((s) => s.focusedTaskId)

  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const list = order.map((id) => tasks[id]).filter(Boolean)
  // 运行中排前面，其余按创建顺序
  const sorted = [...list].sort((a, b) => {
    const rank = (s: string) => (s === 'running' ? 0 : s === 'queued' ? 1 : s === 'stopping' ? 2 : 3)
    return rank(a.state) - rank(b.state)
  })

  return (
    <section className="cyber-panel flex min-h-0 flex-col rounded-xl border border-cyber-border-subtle bg-cyber-bg-panel/60">
      <header className="flex flex-shrink-0 items-center justify-between border-b border-cyber-border-subtle px-3 py-2">
        <div className="flex items-center gap-2">
          <Layers className="h-3.5 w-3.5 text-cyber-text-muted" />
          <span className="text-[12px] font-semibold text-cyber-text-primary">任务矩阵</span>
          <span className="rounded-md bg-cyber-bg-tertiary px-1.5 py-0.5 text-[10px] tabular-nums text-cyber-text-muted">
            {list.length}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-cyber-text-muted">点击卡片切换右侧现场画面</span>
          {list.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                const fmt = e.target.value as 'csv' | 'xlsx' | 'json'
                if (fmt) void downloadUrl(tasksApi.exportAllUrl(fmt), `采集任务总览.${fmt}`)
              }}
              title="导出所有任务的汇总台账（xlsx 含汇总 / 事件时间线 / 风控异常三张表）"
              className="h-6 rounded-md border border-cyber-border-subtle bg-cyber-bg-tertiary px-1 text-[10px] text-cyber-text-secondary outline-none focus:border-cyber-neon-cyan/60"
            >
              <option value="">导出台账</option>
              <option value="csv">CSV</option>
              <option value="xlsx">Excel (.xlsx)</option>
              <option value="json">JSON</option>
            </select>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
        {sorted.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-2 px-6 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-cyber-border-default text-cyber-text-muted">
              <Inbox className="h-4 w-4" />
            </div>
            <p className="text-[13px] font-medium text-cyber-text-secondary">还没有任务</p>
            <p className="text-[11px] leading-relaxed text-cyber-text-muted">
              在上方配置区选平台 / 关键词后点「启动新任务」。
              <br />
              想同时跑多个就再点一次——超出并发闸门的任务会排队，前一个结束自动接续。
            </p>
          </div>
        ) : (
          sorted.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              focused={task.id === focusedTaskId}
              nowMs={nowMs}
            />
          ))
        )}
      </div>
    </section>
  )
}
