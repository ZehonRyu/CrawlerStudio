import { create } from 'zustand'
import type { CrawlerEvent, TaskSummary } from '@/types/crawler'

/**
 * 任务指挥舱状态。
 *
 * 数据来源只有两条：
 *   1. REST 快照（首屏 / 重连后补齐）
 *   2. /ws/tasks 增量（state / item / comment / risk / error / login / progress / frame）
 *
 * 这里不做任何"模拟数据"，界面上的每个数字都能在后端事件里找到出处。
 */

const MAX_EVENTS = 260

export interface FrameState {
  src: string
  ts: number
  w: number
  h: number
}

interface TaskStateStore {
  tasks: Record<string, TaskSummary>
  order: string[]
  events: CrawlerEvent[]
  frames: Record<string, FrameState>
  /** 需要扫码的任务：task_id -> 首次提示时间 */
  pendingQr: Record<string, number>
  gate: number
  connected: boolean
  focusedTaskId: string | null

  applySnapshot: (tasks: TaskSummary[], gate?: number) => void
  upsertTask: (task: TaskSummary) => void
  pushEvent: (event: CrawlerEvent) => void
  setFrame: (taskId: string, frame: FrameState) => void
  setGate: (gate: number) => void
  setConnected: (connected: boolean) => void
  setFocused: (taskId: string | null) => void
  removeTask: (taskId: string) => void
  reset: () => void
}

function mergeTask(prev: TaskSummary | undefined, next: TaskSummary): TaskSummary {
  return prev ? { ...prev, ...next } : next
}

function eventKey(e: CrawlerEvent) {
  return `${e.task_id}:${e.seq}`
}

export const useTaskStore = create<TaskStateStore>((set, get) => ({
  tasks: {},
  order: [],
  events: [],
  frames: {},
  pendingQr: {},
  gate: 2,
  connected: false,
  focusedTaskId: null,

  applySnapshot: (tasks, gate) =>
    set((state) => {
      const nextTasks: Record<string, TaskSummary> = {}
      const nextOrder: string[] = []
      tasks.forEach((task) => {
        nextTasks[task.id] = mergeTask(state.tasks[task.id], task)
        nextOrder.push(task.id)
      })
      const focused =
        state.focusedTaskId && nextTasks[state.focusedTaskId]
          ? state.focusedTaskId
          : nextOrder.find((id) => nextTasks[id].state === 'running') ?? nextOrder[0] ?? null
      return {
        tasks: nextTasks,
        order: nextOrder,
        gate: gate ?? state.gate,
        focusedTaskId: focused,
      }
    }),

  upsertTask: (task) =>
    set((state) => {
      const exists = state.order.includes(task.id)
      const nextFocused =
        state.focusedTaskId ??
        (task.state === 'running' ? task.id : state.order[0] ?? null)
      return {
        tasks: { ...state.tasks, [task.id]: mergeTask(state.tasks[task.id], task) },
        order: exists ? state.order : [...state.order, task.id],
        focusedTaskId: nextFocused,
      }
    }),

  pushEvent: (event) =>
    set((state) => {
      const key = eventKey(event)
      const seen = state.events.some((e) => eventKey(e) === key)
      if (seen) return state

      const events = [...state.events, event]
      if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS)

      // 事件顺带更新任务计数，避免等 REST 轮询
      const current = state.tasks[event.task_id]
      let tasks = state.tasks
      let order = state.order

      // 新任务第一次发声（state 事件）时先建一张卡片占位，随后 REST 轮询补齐真实数字
      if (!current && event.kind === 'state') {
        const stub: TaskSummary = {
          id: event.task_id,
          platform: String(event.data.platform ?? ''),
          crawler_type: String(event.data.crawler_type ?? ''),
          state: (String(event.data.state ?? 'queued') as TaskSummary['state']),
          keyword: String(event.data.keyword ?? ''),
          page: 1,
          items: 0,
          comments: 0,
          ok: 0,
          failed: 0,
          risk_hits: 0,
          progress: 0,
          started_at: null,
          ended_at: null,
          last_action: String(event.data.message ?? ''),
          error: null,
          cdp_port: Number(event.data.cdp_port ?? 0),
        }
        tasks = { ...state.tasks, [event.task_id]: stub }
        order = [...state.order, event.task_id]
      }

      const task = tasks[event.task_id]
      if (task) {
        const patch: Partial<TaskSummary> = {}
        if (event.kind === 'item') {
          patch.items = task.items + 1
          patch.ok = task.ok + 1
          const cid = String(event.data.content_id ?? '')
          patch.last_action = cid ? `抓到内容 ${cid}` : '抓到一条内容'
        } else if (event.kind === 'comment') {
          patch.comments = task.comments + 1
          patch.last_action = `抓到评论 ${String(event.data.content_id ?? '')}`.trim()
        } else if (event.kind === 'risk') {
          patch.risk_hits = task.risk_hits + 1
          patch.last_action = `风控：${String(event.data.marker ?? '')}`
          if (event.data.action === 'abort') patch.state = 'aborted'
        } else if (event.kind === 'error' && event.data.level === 'error') {
          patch.failed = task.failed + 1
          patch.last_action = String(event.data.message ?? '')
        } else if (event.kind === 'progress') {
          if (event.data.page) patch.page = Number(event.data.page)
          if (event.data.keyword) patch.keyword = String(event.data.keyword)
          if (event.data.wait_sec) patch.last_action = `随机间隔 ${event.data.wait_sec}s`
        } else if (event.kind === 'state') {
          const s = String(event.data.state ?? '')
          if (s) patch.state = s as TaskSummary['state']
          if (event.data.message) patch.last_action = String(event.data.message)
          if (s === 'running' && event.data.command) {
            patch.last_action = `浏览器就绪 · CDP :${task.cdp_port || '-'}`
          }
        }
        if (Object.keys(patch).length) tasks = { ...tasks, [event.task_id]: { ...task, ...patch } }
      }

      // 扫码状态：need_qr 记下、login ok 清掉
      let pendingQr = state.pendingQr
      if (event.kind === 'login') {
        if (event.data.status === 'need_qr') {
          pendingQr = { ...pendingQr, [event.task_id]: Date.now() }
        } else if (event.data.status === 'ok') {
          const next = { ...pendingQr }
          delete next[event.task_id]
          pendingQr = next
        }
      }

      return {
        events,
        tasks,
        order,
        pendingQr,
        focusedTaskId: state.focusedTaskId ?? order[0] ?? null,
      }
    }),

  setFrame: (taskId, frame) =>
    set((state) => {
      const prev = state.frames[taskId]
      if (prev && prev.ts >= frame.ts) return state
      return { frames: { ...state.frames, [taskId]: frame } }
    }),

  setGate: (gate) => set({ gate }),
  setConnected: (connected) => set({ connected }),
  setFocused: (taskId) => set({ focusedTaskId: taskId }),

  removeTask: (taskId) =>
    set((state) => {
      const tasks = { ...state.tasks }
      delete tasks[taskId]
      return {
        tasks,
        order: state.order.filter((id) => id !== taskId),
        focusedTaskId: get().focusedTaskId === taskId ? null : state.focusedTaskId,
      }
    }),

  reset: () =>
    set({
      tasks: {},
      order: [],
      events: [],
      frames: {},
      pendingQr: {},
      focusedTaskId: null,
    }),
}))
