export interface ParsedId {
  id: string
  type: 'video' | 'creator' | 'unknown'
  original: string
  isValid: boolean
}

// URL patterns for different platforms
const platformPatterns: Record<string, {
  video: RegExp[]
  creator: RegExp[]
  // 平台特有的“纯 ID”形态（例如抖音 sec_uid 本身就是一串 Base64 风格字符）
  directCreator?: RegExp[]
}> = {
  xhs: {
    video: [
      /xiaohongshu\.com\/explore\/([a-zA-Z0-9]+)/,
      /xiaohongshu\.com\/discovery\/item\/([a-zA-Z0-9]+)/,
      /xhslink\.com\/([a-zA-Z0-9]+)/,
    ],
    creator: [
      /xiaohongshu\.com\/user\/profile\/([a-zA-Z0-9]+)/,
    ],
  },
  dy: {
    video: [
      /douyin\.com\/video\/(\d+)/,
      /v\.douyin\.com\/([a-zA-Z0-9]+)/,
      /iesdouyin\.com\/share\/video\/(\d+)/,
    ],
    creator: [
      /douyin\.com\/user\/([a-zA-Z0-9_-]+)/,
    ],
    directCreator: [
      /^(MS4wLjABAAAA[\w-]{10,})$/,
    ],
  },
  bili: {
    video: [
      /bilibili\.com\/video\/(BV[a-zA-Z0-9]+)/,
      /bilibili\.com\/video\/(av\d+)/,
      /b23\.tv\/([a-zA-Z0-9]+)/,
    ],
    creator: [
      /space\.bilibili\.com\/(\d+)/,
    ],
  },
  wb: {
    video: [
      /weibo\.com\/\d+\/([a-zA-Z0-9]+)/,
      /m\.weibo\.cn\/status\/(\d+)/,
    ],
    creator: [
      /weibo\.com\/u\/(\d+)/,
      /weibo\.com\/([a-zA-Z0-9]+)$/,
    ],
  },
  ks: {
    video: [
      /kuaishou\.com\/short-video\/([a-zA-Z0-9_-]+)/,
      /v\.kuaishou\.com\/([a-zA-Z0-9]+)/,
    ],
    creator: [
      /kuaishou\.com\/profile\/([a-zA-Z0-9_-]+)/,
    ],
  },
}

export function parseUrl(input: string, platform: string): ParsedId {
  const trimmed = input.trim()

  const patterns = platformPatterns[platform]

  // 平台特有的纯 ID 形态（如抖音 sec_uid）优先判定
  if (patterns?.directCreator) {
    for (const pattern of patterns.directCreator) {
      if (pattern.test(trimmed)) {
        return {
          id: trimmed,
          type: 'creator',
          original: trimmed,
          isValid: true,
        }
      }
    }
  }

  // If it's just an ID (no URL structure), return as unknown type
  if (!trimmed.includes('/') && !trimmed.includes('.')) {
    return {
      id: trimmed,
      type: 'unknown',
      original: trimmed,
      isValid: trimmed.length > 0,
    }
  }

  if (!patterns) {
    return {
      id: trimmed,
      type: 'unknown',
      original: trimmed,
      isValid: false,
    }
  }

  // Try video patterns
  for (const pattern of patterns.video) {
    const match = trimmed.match(pattern)
    if (match && match[1]) {
      return {
        id: match[1],
        type: 'video',
        original: trimmed,
        isValid: true,
      }
    }
  }

  // Try creator patterns
  for (const pattern of patterns.creator) {
    const match = trimmed.match(pattern)
    if (match && match[1]) {
      return {
        id: match[1],
        type: 'creator',
        original: trimmed,
        isValid: true,
      }
    }
  }

  // Fallback: try to extract any ID-like segment
  const urlMatch = trimmed.match(/([a-zA-Z0-9_-]{6,})/)
  if (urlMatch) {
    return {
      id: urlMatch[1],
      type: 'unknown',
      original: trimmed,
      isValid: false,
    }
  }

  return {
    id: trimmed,
    type: 'unknown',
    original: trimmed,
    isValid: false,
  }
}

export function parseMultipleUrls(input: string, platform: string): ParsedId[] {
  if (!input.trim()) return []

  const items = input
    .split(/[,\n]+/)
    .map(s => s.trim())
    .filter(Boolean)

  return items.map(item => parseUrl(item, platform))
}
