import axios from 'axios'
import type { CrawlerEvent, TaskSummary } from '@/types/crawler'

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Types
export interface CrawlerConfig {
  platform: string
  login_type: string
  crawler_type: string
  keywords: string
  start_page: number
  enable_comments: boolean
  enable_sub_comments: boolean
  enable_media: boolean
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

export interface FilePreviewResponse {
  data: Record<string, unknown>[]
  total: number
  columns?: string[]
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

// API functions
export const crawlerApi = {
  start: (config: CrawlerConfig) => api.post('/crawler/start', config),
  stop: () => api.post('/crawler/stop'),
  getStatus: () => api.get<CrawlerStatus>('/crawler/status'),
  getLogs: (limit = 100) => api.get<{ logs: LogEntry[] }>('/crawler/logs', { params: { limit } }),
}

/** 多任务接口：一个任务 = 一个独立进程 + 一条事件流 + 一路现场画面 */
export const tasksApi = {
  create: (config: CrawlerConfig) => api.post<TaskSummary>('/crawler/tasks', config),
  list: () => api.get<TaskSummary[]>('/crawler/tasks'),
  get: (id: string) => api.get<TaskSummary>(`/crawler/tasks/${id}`),
  stop: (id: string) => api.post(`/crawler/tasks/${id}/stop`),
  events: (id: string, after = 0, limit = 400) =>
    api.get<{ events: CrawlerEvent[] }>(`/crawler/tasks/${id}/events`, {
      params: { after, limit },
    }),
  getGate: () => api.get<{ gate: number; running: number }>('/crawler/gate'),
  setGate: (gate: number) => api.post<{ gate: number }>('/crawler/gate', { gate }),
  /** 单任务报告：md / xlsx 给人看，json 给程序用 */
  exportUrl: (id: string, format: 'md' | 'json' | 'xlsx' = 'md') =>
    `/api/crawler/tasks/${encodeURIComponent(id)}/export?format=${format}`,
  /** 所有任务的台账：csv / xlsx 给 Excel，json 给程序 */
  exportAllUrl: (format: 'csv' | 'json' | 'xlsx' = 'csv') =>
    `/api/crawler/export/tasks?format=${format}`,
}

export const dataApi = {
  getFiles: (platform?: string, fileType?: string) =>
    api.get<{ files: DataFile[] }>('/data/files', { params: { platform, file_type: fileType } }),
  getFileContent: (path: string, limit = 100) =>
    api.get<FilePreviewResponse>('/data/files/' + encodePath(path), {
      params: { preview: true, limit },
    }),
  getStats: () => api.get('/data/stats'),
  getDownloadUrl: (path: string) => `/api/data/download/${encodePath(path)}`,
  /** 规范化导出：把 jsonl/json/csv/xlsx 统一转成带样式的 Excel / CSV */
  getExportUrl: (path: string, format: 'xlsx' | 'csv' = 'xlsx') =>
    `/api/data/export/${encodePath(path)}?format=${format}`,
}

/** 逐段编码，避免文件名里的中文 / 空格 / # 破坏 URL */
export function encodePath(path: string): string {
  return path.split('/').map((seg) => encodeURIComponent(seg)).join('/')
}

/**
 * 触发浏览器下载：优先 fetch 成 blob 再点 <a download>，
 * 这样能带上文件名，也不会被弹窗拦截；取不到时退回直接开新标签。
 */
export async function downloadUrl(url: string, filename?: string): Promise<void> {
  try {
    const resp = await fetch(url)
    if (!resp.ok) throw new Error(`${resp.status}`)
    const blob = await resp.blob()
    const objectUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = objectUrl
    a.download = filename || ''
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000)
  } catch {
    window.open(url, '_blank')
  }
}

export const configApi = {
  getPlatforms: () => api.get<{ platforms: Platform[] }>('/config/platforms'),
  getOptions: () =>
    api.get<{
      login_types: ConfigOption[]
      crawler_types: ConfigOption[]
      save_options: ConfigOption[]
    }>('/config/options'),
}

export interface EnvCheckResult {
  success: boolean
  message: string
  output?: string
  error?: string
}

export const envApi = {
  check: () => api.get<EnvCheckResult>('/env/check'),
}

export interface BrowserProbe {
  ok: boolean
  kind: string | null
  label: string | null
  version: string | null
  bundled_installed: boolean
  can_install: boolean
  download_host: string
  platform: string
  candidates: { channel: string; label: string; path: string }[]
}

export interface BrowserInstallStatus {
  state: 'idle' | 'running' | 'done' | 'error'
  error: string | null
  progress: number
  log: string[]
  bundled_installed: boolean
  target: string
}

export const systemApi = {
  browser: () => api.get<BrowserProbe>('/system/browser'),
  installBrowser: () => api.post<{ started: boolean; reason: string }>('/system/browser/install'),
  installProgress: () => api.get<BrowserInstallStatus>('/system/browser/install'),
}

export default api
