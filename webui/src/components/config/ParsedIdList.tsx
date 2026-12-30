import { useMemo } from 'react'
import { Check, AlertTriangle, X } from 'lucide-react'
import { parseMultipleUrls, type ParsedId } from '@/lib/urlParser'

interface ParsedIdListProps {
  value: string
  platform: string
  type: 'detail' | 'creator'
  /** 传了就可以点 X 从文本里删掉该项（返回新的文本） */
  onChange?: (text: string) => void
  disabled?: boolean
}

export function ParsedIdList({ value, platform, type, onChange, disabled }: ParsedIdListProps) {
  const parsed = useMemo(() => parseMultipleUrls(value, platform), [value, platform])
  const items = useMemo(
    () => value.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean),
    [value]
  )

  if (parsed.length === 0) return null

  const hasInvalid = parsed.some(
    (item) =>
      !item.isValid ||
      (type === 'detail' && item.type === 'creator') ||
      (type === 'creator' && item.type === 'video')
  )

  const removeAt = (index: number) => {
    if (!onChange) return
    const next = items.filter((_, i) => i !== index)
    onChange(next.join('\n'))
  }

  return (
    <div className="mt-2 space-y-1.5">
      {parsed.length > 1 && (
        <div className="text-[11px] text-cyber-text-muted">
          {hasInvalid
            ? `识别到 ${parsed.length} 项，橙色那条没看懂，点 × 删掉重贴`
            : `已识别 ${parsed.length} ${type === 'detail' ? '条内容' : '位博主'}`}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {parsed.map((item, index) => (
          <ParsedIdTag
            key={`${item.id}-${index}`}
            item={item}
            index={index}
            expectedType={type}
            onRemove={!disabled && onChange && index < items.length ? () => removeAt(index) : undefined}
          />
        ))}
      </div>
    </div>
  )
}

interface ParsedIdTagProps {
  item: ParsedId
  index: number
  expectedType: 'detail' | 'creator'
  onRemove?: () => void
}

function ParsedIdTag({ item, index, expectedType, onRemove }: ParsedIdTagProps) {
  const typeMatch =
    item.type === 'unknown' ||
    (expectedType === 'detail' && item.type === 'video') ||
    (expectedType === 'creator' && item.type === 'creator')

  const needsWarning = !item.isValid || !typeMatch

  const label = needsWarning
    ? '没认出'
    : `${expectedType === 'creator' ? '博主' : '内容'} ${index + 1}`

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium ${
        needsWarning
          ? 'border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
          : 'border border-cyber-neon-cyan/30 bg-cyber-neon-cyan/10 text-cyber-neon-cyan'
      }`}
      title={item.original}
    >
      {needsWarning ? (
        <AlertTriangle className="h-3 w-3 flex-shrink-0" />
      ) : (
        <Check className="h-3 w-3 flex-shrink-0" />
      )}
      <span className="max-w-[120px] truncate">{label}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          title="从输入里移除这一项"
          className="ml-0.5 transition-colors hover:text-rose-500"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  )
}
