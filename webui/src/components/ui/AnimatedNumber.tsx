import { useEffect, useRef, useState } from 'react'

/**
 * 数字滚动：只在数值变化时做短促 ease-out 插值，首次挂载直接显示真实值。
 * 尊重 prefers-reduced-motion，且不做任何假数据。
 */
export function AnimatedNumber({
  value,
  duration = 420,
  className,
}: {
  value: number
  duration?: number
  className?: string
}) {
  const [display, setDisplay] = useState(value)
  const current = useRef(value)

  useEffect(() => {
    const from = current.current
    if (from === value) return

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      current.current = value
      setDisplay(value)
      return
    }

    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      const next = Math.round(from + (value - from) * eased)
      current.current = next
      setDisplay(next)
      if (p < 1) raf = requestAnimationFrame(tick)
      else current.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  return <span className={className}>{display.toLocaleString('zh-CN')}</span>
}
