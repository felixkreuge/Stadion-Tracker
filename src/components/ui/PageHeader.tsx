import type { ReactNode } from 'react'

export function PageHeader({ kicker, title, right }: { kicker?: string; title: string; right?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-3">
      <div>
        {kicker && <div className="label">{kicker}</div>}
        <h1 className="text-[2.6rem] leading-[0.9]">{title}</h1>
      </div>
      {right}
    </header>
  )
}
