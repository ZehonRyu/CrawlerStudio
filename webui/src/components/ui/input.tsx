import * as React from 'react'
import { cn } from '@/lib/utils'

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'flex h-10 w-full rounded-[10px] border border-cyber-border-default bg-cyber-bg-tertiary px-3 py-2 text-sm text-cyber-text-primary transition-all file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-cyber-text-muted focus-visible:border-cyber-neon-cyan/70 focus-visible:bg-cyber-bg-panel focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_rgb(var(--cyber-neon-cyan)/0.14)] disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = 'Input'

export { Input }
