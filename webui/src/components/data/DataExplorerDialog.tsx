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
          className="h-8 rounded-lg border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-slate-300 hover:border-indigo-400/40 hover:bg-white/[0.07] hover:text-slate-100"
        >
          <Database className="w-3.5 h-3.5" />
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
