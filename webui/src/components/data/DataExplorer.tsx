import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { FolderOpen, RefreshCw } from 'lucide-react'
import { dataApi } from '@/lib/api'
import { platformMeta } from '@/lib/mission'
import { formatFileSize } from '@/lib/utils'
import { FileCard } from './FileCard'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { DataFile } from '@/types/crawler'

// 从文件名提取类别：creator_contents_xxx / search_comments_xxx / 作品清单_xxx …
// 只有已知前缀才单独成类，其余统一归到"其他"，避免一堆一次性 chip
const KNOWN_PREFIXES = [
  'creator_contents',
  'search_contents',
  'search_comments',
  'search_videos',
  'search_creators',
  'search_notes',
  'detail_contents',
]

function extractCategory(filename: string): string {
  const lower = filename.toLowerCase()
  const match = lower.match(/^([a-z]+_[a-z]+)/)
  if (match && KNOWN_PREFIXES.includes(match[1])) return match[1]
  if (lower.startsWith('asr')) return 'asr'
  if (filename.startsWith('作品清单')) return 'works'
  if (/\.(md|txt)$/i.test(filename)) return 'docs'
  return 'other'
}

const CATEGORY_LABELS: Record<string, string> = {
  creator_contents: '作者作品',
  search_contents: '搜索结果',
  search_videos: '视频列表',
  search_comments: '评论',
  search_creators: '作者列表',
  search_notes: '笔记',
  detail_contents: '详情',
  asr: '转写',
  works: '作品清单',
  docs: '文档',
  other: '其他',
}

const PLATFORM_FILTERS = ['all', 'dy', 'xhs', 'ks', 'bili', 'wb', 'tieba', 'zhihu']

export function DataExplorer() {
  const { t } = useTranslation('data')
  const [activeTab, setActiveTab] = useState<string>('all')
  const [platform, setPlatform] = useState<string>('all')

  const filesQuery = useQuery({
    queryKey: ['dataFiles', platform],
    queryFn: async () => {
      const { data } = await dataApi.getFiles(platform === 'all' ? undefined : platform)
      return data.files
    },
    refetchInterval: 15000,
  })

  const statsQuery = useQuery({
    queryKey: ['dataStats'],
    queryFn: async () => {
      const { data } = await dataApi.getStats()
      return data as { total_files: number; total_size: number; by_platform: Record<string, number> }
    },
    refetchInterval: 30000,
  })

  const files: DataFile[] = filesQuery.data || []
  const stats = statsQuery.data

  const categories = useMemo(() => {
    const counts: Record<string, number> = {}
    files.forEach((file) => {
      const category = extractCategory(file.name)
      counts[category] = (counts[category] || 0) + 1
    })
    return Object.entries(counts).sort((a, b) => b[1] - a[1])
  }, [files])

  const displayFiles = useMemo(() => {
    if (activeTab === 'all') return files
    return files.filter((file) => extractCategory(file.name) === activeTab)
  }, [files, activeTab])

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* 头部：标题 + 概览 + 刷新 */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-tight text-cyber-text-primary">
            {t('explorer.title')}
          </h2>
          <Badge variant="default" className="font-mono">
            {t('explorer.records', { count: stats?.total_files ?? files.length })}
          </Badge>
          {stats && (
            <span className="font-mono text-[11px] text-cyber-text-muted">
              {formatFileSize(stats.total_size)}
            </span>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void filesQuery.refetch()
            void statsQuery.refetch()
          }}
          disabled={filesQuery.isRefetching}
          className="h-7 px-2 font-mono text-[11px]"
        >
          <RefreshCw className={`mr-1 h-3 w-3 ${filesQuery.isRefetching ? 'animate-spin' : ''}`} />
          {t('explorer.rescan')}
        </Button>
      </div>

      {/* 平台筛选 */}
      <div className="mb-3 flex flex-wrap items-center gap-1">
        {PLATFORM_FILTERS.map((value) => {
          const label = value === 'all' ? '全部平台' : platformMeta(value).label
          const count = value === 'all' ? undefined : stats?.by_platform?.[value]
          return (
            <button
              key={value}
              onClick={() => {
                setPlatform(value)
                setActiveTab('all')
              }}
              className={`rounded-md px-2 py-1 text-[11px] transition-colors ${
                platform === value
                  ? 'bg-cyber-neon-cyan/12 text-cyber-neon-cyan ring-1 ring-inset ring-cyber-neon-cyan/30'
                  : 'text-cyber-text-muted hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary'
              }`}
            >
              {label}
              {count ? ` ${count}` : ''}
            </button>
          )
        })}
      </div>

      {/* 类别筛选 */}
      {files.length > 0 && categories.length > 1 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setActiveTab('all')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-mono transition-colors ${
              activeTab === 'all'
                ? 'bg-cyber-bg-tertiary text-cyber-text-primary ring-1 ring-inset ring-cyber-border-default'
                : 'text-cyber-text-muted hover:text-cyber-text-primary'
            }`}
          >
            {t('explorer.allCategories')} ({files.length})
          </button>
          {categories.map(([category, count]) => (
            <button
              key={category}
              onClick={() => setActiveTab(category)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-mono transition-colors ${
                activeTab === category
                  ? 'bg-cyber-bg-tertiary text-cyber-text-primary ring-1 ring-inset ring-cyber-border-default'
                  : 'text-cyber-text-muted hover:text-cyber-text-primary'
              }`}
            >
              {CATEGORY_LABELS[category] || category.replace(/_/g, ' ')} ({count})
            </button>
          ))}
        </div>
      )}

      {/* 内容 */}
      {filesQuery.isLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <div className="animate-pulse text-[13px] text-cyber-text-muted">
            {t('explorer.loading')}
          </div>
        </div>
      ) : files.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <FolderOpen className="mb-3 h-12 w-12 text-cyber-text-muted/50" />
          <h3 className="mb-1 text-[14px] font-semibold text-cyber-text-primary">
            {t('explorer.noData')}
          </h3>
          <p className="max-w-md text-[12px] leading-relaxed text-cyber-text-muted">
            {t('explorer.noDataHint')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {displayFiles.map((file) => (
            <FileCard key={file.path} file={file} />
          ))}
        </div>
      )}
    </div>
  )
}
