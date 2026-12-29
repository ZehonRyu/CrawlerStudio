export interface CrawlerConfig {
  platform: string
  login_type: string
  crawler_type: string
  keywords: string
  specified_ids: string  // 详情模式下的帖子/视频ID
  creator_ids: string    // 创作者模式下的创作者ID
  start_page: number
  enable_comments: boolean
  enable_sub_comments: boolean
  enable_media: boolean  // 是否下载媒体（封面/视频/图文图片），支持 xhs/dy/ks/bili/wb
  save_option: string
  cookies: string
  headless: boolean
}

export interface CrawlerStatus {
  status: 'idle' | 'running' | 'stopping' | 'error'
  platform: string | null
  crawler_type: string | null
  started_at: string | null
  error_message: string | null
}

export interface LogEntry {
  id: number
  timestamp: string
  level: 'info' | 'warning' | 'error' | 'success' | 'debug'
  message: string
}

export interface DataFile {
  name: string
  path: string
  size: number
  modified_at: number
  record_count: number | null
  type: string
  platform?: string | null
}

export interface Platform {
  value: string
  label: string
  icon: string
}

export interface ConfigOption {
  value: string
  label: string
}

/* ---------------- 多任务（任务指挥舱） ---------------- */

export type TaskState =
  | 'queued'
  | 'running'
  | 'stopping'
  | 'done'
  | 'failed'
  | 'aborted'

export interface TaskSummary {
  id: string
  platform: string
  crawler_type: string
  state: TaskState
  keyword: string
  page: number
  items: number
  comments: number
  ok: number
  failed: number
  risk_hits: number
  progress: number
  started_at: number | null
  ended_at: number | null
  last_action: string
  error: string | null
  cdp_port: number
  samples?: number
}

export type EventKind =
  | 'state'
  | 'item'
  | 'comment'
  | 'progress'
  | 'risk'
  | 'error'
  | 'login'
  | 'frame'
  | 'log'

export interface CrawlerEvent {
  v?: number
  type: 'event'
  task_id: string
  seq: number
  ts: number
  kind: EventKind
  scope: string
  // 各 kind 的 data 字段不同，前端按 kind 取用
  data: Record<string, unknown>
}

export interface FramePayload {
  jpeg: string
  w: number
  h: number
  ts: number
  bytes?: number
}

export interface TaskSnapshot {
  type: 'snapshot'
  tasks: TaskSummary[]
  gate: number
}
