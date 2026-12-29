import { useEffect, useRef } from 'react'
import { useTaskStore } from '@/store/taskStore'
import type { CrawlerEvent, FramePayload, TaskSnapshot } from '@/types/crawler'

/**
 * 任务事件流：/api/ws/tasks
 *
 * - 连接后先收到 snapshot（全量任务 + 并发闸门）
 * - 之后是逐条事件；kind="frame" 的 data 里带 base64 JPEG（现场画面）
 * - 断线后指数退避重连，最大 8s
 *
 * 单独于日志 WS 存在：日志保留全量文本给「原始日志」抽屉，事件流只负责结构化展示。
 */
export function useTaskStream() {
  const startedRef = useRef(false)

  useEffect(() => {
    // React 18 StrictMode 下 effect 会跑两次，用模块级单例避免双连接
    if (startedRef.current) return
    startedRef.current = true

    let ws: WebSocket | null = null
    let retry = 0
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let heartbeat: ReturnType<typeof setInterval> | null = null
    let disposed = false

    const store = useTaskStore.getState

    const connect = () => {
      if (disposed) return
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const url = `${protocol}//${window.location.host}/api/ws/tasks`
      ws = new WebSocket(url)

      ws.onopen = () => {
        retry = 0
        store().setConnected(true)
        // 订阅全部任务的现场画面（并发闸门 ≤ 4，带宽可控）
        ws?.send(JSON.stringify({ subscribe_all: true }))
      }

      ws.onmessage = (event) => {
        const raw = event.data as string
        if (raw === 'ping') {
          ws?.send('pong')
          return
        }
        if (raw === 'pong') return

        let payload: unknown
        try {
          payload = JSON.parse(raw)
        } catch {
          return
        }

        const snapshot = payload as TaskSnapshot
        if (snapshot.type === 'snapshot') {
          store().applySnapshot(snapshot.tasks ?? [], snapshot.gate)
          return
        }

        const evt = payload as CrawlerEvent
        if (evt.type !== 'event') return

        if (evt.kind === 'frame') {
          const frame = evt.data as unknown as FramePayload
          if (!frame?.jpeg) return
          store().setFrame(evt.task_id, {
            src: `data:image/jpeg;base64,${frame.jpeg}`,
            ts: frame.ts,
            w: frame.w,
            h: frame.h,
          })
          return
        }

        store().pushEvent(evt)
      }

      ws.onclose = () => {
        store().setConnected(false)
        if (disposed) return
        const delay = Math.min(8000, 600 * 2 ** retry)
        retry += 1
        reconnectTimer = setTimeout(connect, delay)
      }

      ws.onerror = () => {
        // onclose 会接管重连，这里只关掉当前连接避免半开
        ws?.close()
      }
    }

    connect()

    heartbeat = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send('ping')
    }, 30000)

    return () => {
      disposed = true
      startedRef.current = false
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (heartbeat) clearInterval(heartbeat)
      ws?.close()
      ws = null
    }
  }, [])
}
