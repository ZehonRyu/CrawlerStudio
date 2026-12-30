import { useEffect } from 'react'
import { useUiStore } from '@/store/uiStore'

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable
}

/** 效率快捷键：1 指挥舱 / 2 原始日志 / F 专注模式 / T 遥测面板 / / 搜索事件 / Esc 退出专注。 */
export function useHotkeys(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const ui = useUiStore.getState()

      if (event.key === 'Escape') {
        if (ui.focusMode) {
          ui.setFocusMode(false)
          event.preventDefault()
        } else if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur()
        }
        return
      }

      if (isTyping(event.target)) return

      if (event.key === '1') {
        ui.setView('console')
        event.preventDefault()
      } else if (event.key === '2') {
        ui.setView('raw')
        event.preventDefault()
      } else if (event.key === 'f' || event.key === 'F') {
        ui.toggleFocusMode()
        event.preventDefault()
      } else if (event.key === 't' || event.key === 'T') {
        ui.toggleTelemetry()
        event.preventDefault()
      } else if (event.key === '/') {
        ui.setView('console')
        const input = document.getElementById('event-search-input')
        if (input instanceof HTMLInputElement) {
          input.focus()
          event.preventDefault()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
