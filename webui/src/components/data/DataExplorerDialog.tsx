import { useTranslation } from 'react-i18next'
import { Database } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { DataExplorer } from './DataExplorer'

export function DataExplorerDialog() {
  const { t } = useTranslation('data')

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-7 rounded-md border-cyber-border-subtle bg-cyber-bg-panel px-2 text-[11px] font-normal text-cyber-text-secondary hover:border-cyber-neon-cyan/35 hover:text-cyber-neon-cyan"
          title="浏览 data/ 目录里的采集结果，可预览与下载"
        >
          <Database className="mr-1 h-3 w-3" />
          {t('dialog.button')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[85vh] overflow-hidden">
        <DialogHeader>
          <DialogTitle>{t('dialog.title')}</DialogTitle>
        </DialogHeader>
        <div className="overflow-auto max-h-[calc(85vh-100px)] pr-2">
          <DataExplorer />
        </div>
      </DialogContent>
    </Dialog>
  )
}
