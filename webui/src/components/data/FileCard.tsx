import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileJson, FileSpreadsheet, FileText, Download, Eye, Sheet } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { dataApi, downloadUrl } from '@/lib/api'
import { formatFileSize, formatDateTime } from '@/lib/utils'
import { platformMeta } from '@/lib/mission'
import { DataPreviewDialog } from './preview/DataPreviewDialog'
import type { DataFile } from '@/types/crawler'

interface FileCardProps {
  file: DataFile
}

const fileIcons: Record<string, typeof FileJson> = {
  json: FileJson,
  jsonl: FileJson,
  csv: FileSpreadsheet,
  xlsx: FileSpreadsheet,
  xls: FileSpreadsheet,
  md: FileText,
  txt: FileText,
}

const fileStyles: Record<string, string> = {
  json: 'text-amber-600 dark:text-amber-400',
  jsonl: 'text-amber-600 dark:text-amber-400',
  csv: 'text-emerald-600 dark:text-emerald-400',
  xlsx: 'text-sky-600 dark:text-sky-400',
  xls: 'text-sky-600 dark:text-sky-400',
  md: 'text-violet-600 dark:text-violet-400',
  txt: 'text-cyber-text-muted',
}

export function FileCard({ file }: FileCardProps) {
  const { t } = useTranslation('data')
  const [previewOpen, setPreviewOpen] = useState(false)

  const Icon = fileIcons[file.type] || FileText
  const iconClass = fileStyles[file.type] || 'text-cyber-text-muted'
  const isPreviewable = ['json', 'jsonl', 'csv', 'xlsx', 'xls', 'md', 'txt'].includes(
    file.type.toLowerCase()
  )
  const canExportExcel = ['json', 'jsonl', 'csv', 'xlsx', 'xls'].includes(file.type.toLowerCase())
  const platform = file.platform ? platformMeta(file.platform) : null

  return (
    <>
      <Card className="relative overflow-hidden transition-colors hover:border-cyber-neon-cyan/35">
        <CardContent className="relative p-4">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border border-cyber-border-subtle bg-cyber-bg-tertiary ${iconClass}`}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3
                className="truncate font-mono text-sm font-medium text-cyber-text-primary"
                title={file.path}
              >
                {file.name}
              </h3>
              <p className="mt-1 font-mono text-xs text-cyber-text-muted">
                {formatFileSize(file.size)}
                {file.record_count !== null && (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {' '}
                    | {t('file.entries', { count: file.record_count })}
                  </span>
                )}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-cyber-text-muted">
                {formatDateTime(file.modified_at)}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-cyber-border-subtle pt-2.5">
            <div className="flex min-w-0 items-center gap-1">
              {platform && (
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${platform.chip}`}>
                  {platform.label}
                </span>
              )}
              <Badge variant="outline" className="font-mono text-[10px]">
                .{file.type.toUpperCase()}
              </Badge>
            </div>
            <div className="flex flex-shrink-0 gap-1">
              {isPreviewable && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[11px] text-cyber-text-secondary hover:bg-cyber-bg-tertiary hover:text-cyber-text-primary"
                  onClick={() => setPreviewOpen(true)}
                >
                  <Eye className="mr-1 h-3 w-3" />
                  {t('file.preview')}
                </Button>
              )}
              {canExportExcel && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[11px] text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-600 dark:text-emerald-400"
                  title="转成带表头样式、冻结首行和筛选的规范化 Excel"
                  onClick={() =>
                    void downloadUrl(
                      dataApi.getExportUrl(file.path, 'xlsx'),
                      `${file.name.replace(/\.[^.]+$/, '')}.xlsx`
                    )
                  }
                >
                  <Sheet className="mr-1 h-3 w-3" />
                  Excel
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px] text-cyber-neon-cyan hover:bg-cyber-neon-cyan/10 hover:text-cyber-neon-cyan"
                onClick={() => void downloadUrl(dataApi.getDownloadUrl(file.path), file.name)}
              >
                <Download className="mr-1 h-3 w-3" />
                {t('file.extract')}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {isPreviewable && (
        <DataPreviewDialog file={file} open={previewOpen} onOpenChange={setPreviewOpen} />
      )}
    </>
  )
}
