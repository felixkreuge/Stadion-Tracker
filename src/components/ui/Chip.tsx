import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Chip({ active, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition active:scale-95 ${
        active ? 'border-ink bg-ink text-paper' : 'border-ink/15 bg-card text-ink-soft'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
