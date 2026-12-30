import type { CrawlerConfig } from '@/types/crawler'

export interface ConfigPreset {
  id: string
  name: string
  config: CrawlerConfig
  created_at: number
}

const PRESETS_KEY = 'crawler_studio_presets_v1'
const CURRENT_KEY = 'crawler_studio_config_v1'

export const DEFAULT_CONFIG: CrawlerConfig = {
  platform: 'bili',
  login_type: 'qrcode',
  crawler_type: 'search',
  keywords: '',
  specified_ids: '',
  creator_ids: '',
  start_page: 1,
  enable_comments: true,
  enable_sub_comments: false,
  enable_media: false,
  save_option: 'jsonl',
  cookies: '',
  headless: false,
}

/** Cookie 不落 localStorage，避免明文凭据留在浏览器里。 */
function sanitize(config: CrawlerConfig): CrawlerConfig {
  return { ...config, cookies: '' }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* 隐私模式或配额不足时静默降级 */
  }
}

export function loadPresets(): ConfigPreset[] {
  const stored = readJson<ConfigPreset[] | null>(PRESETS_KEY, null)
  return Array.isArray(stored) ? stored : []
}

export function savePreset(name: string, config: CrawlerConfig): ConfigPreset[] {
  const trimmed = name.trim()
  if (!trimmed) return loadPresets()
  const list = loadPresets().filter((p) => p.name !== trimmed)
  const next = [
    ...list,
    {
      id: `p-${Date.now().toString(36)}`,
      name: trimmed,
      config: sanitize(config),
      created_at: Date.now(),
    },
  ]
  writeJson(PRESETS_KEY, next)
  return next
}

export function deletePreset(id: string): ConfigPreset[] {
  const next = loadPresets().filter((p) => p.id !== id)
  writeJson(PRESETS_KEY, next)
  return next
}

export function loadSavedConfig(): CrawlerConfig {
  const saved = readJson<Partial<CrawlerConfig> | null>(CURRENT_KEY, null)
  return saved ? { ...DEFAULT_CONFIG, ...sanitize(saved as CrawlerConfig) } : DEFAULT_CONFIG
}

export function saveCurrentConfig(config: CrawlerConfig): void {
  writeJson(CURRENT_KEY, sanitize(config))
}

/** 启动前的最小必填校验，避免空关键词白白拉起一个浏览器进程。 */
export function validateConfig(config: CrawlerConfig): string | null {
  if (config.crawler_type === 'search' && !config.keywords.trim()) {
    return '搜索模式需要至少一个关键词'
  }
  if (config.crawler_type === 'detail' && !config.specified_ids.trim()) {
    return '详情模式需要填写帖子 / 视频 ID 或链接'
  }
  if (config.crawler_type === 'creator' && !config.creator_ids.trim()) {
    return '创作者模式需要填写创作者 ID 或主页链接'
  }
  if (config.login_type === 'cookie' && !config.cookies.trim()) {
    return 'Cookie 登录需要粘贴完整 Cookie'
  }
  return null
}
