import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useTaskStore } from '@/store/taskStore'
import { platformMeta } from '@/lib/mission'

interface QRCodeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  taskId: string | null
}

/**
 * 扫码登录弹层：直接展示该任务的浏览器视口（二维码就在里面），
 * 不再让用户去别的窗口找二维码。
 */
export function QRCodeDialog({ open, onOpenChange, taskId }: QRCodeDialogProps) {
  const tasks = useTaskStore((s) => s.tasks)
  const frames = useTaskStore((s) => s.frames)
  const [tick, setTick] = useState(0)

  const task = taskId ? tasks[taskId] : undefined
  const frame = taskId ? frames[taskId] : undefined

  // 二维码有效期短，提示"已刷新"要真的在跳；关闭由 LiveView 在登录成功后统一处理
  useEffect(() => {
    if (!open) return
    const timer = setInterval(() => setTick((v) => v + 1), 1000)
    return () => clearInterval(timer)
  }, [open])

  const platform = task ? platformMeta(task.platform) : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>扫码登录 · {platform?.label ?? '任务'}</DialogTitle>
          <DialogDescription>
            下面是该任务浏览器的实时画面，请用对应 App 扫码。登录成功后此窗口会自动关闭。
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-hidden rounded-xl border border-cyber-border-subtle bg-cyber-bg-tertiary">
          {frame ? (
            <img
              src={frame.src}
              alt="登录二维码现场画面"
              className="max-h-[62vh] w-full object-contain"
            />
          ) : (
            <div className="flex h-[42vh] items-center justify-center px-8 text-center text-[12px] leading-relaxed text-cyber-text-muted">
              画面还没到（浏览器可能仍在启动）。稍等 1–2 秒，第一帧会自动出现在这里。
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-cyber-text-muted">
          <span>
            画面更新：{frame ? `${Math.max(0, Math.floor((Date.now() - frame.ts * 1000) / 1000))} 秒前` : '等待中'}
            <span className="ml-2 tabular-nums opacity-70">已刷新 {tick}s</span>
          </span>
          <span>如果二维码显示不全，把浏览器窗口调大一点即可——截图取的是整个视口。</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
