import type { ReactNode } from 'react'
import { AccountButton } from '../../features/account/AccountButton'

/** Seitenkopf; rechts optionale Aktionen und (außer auf der Konto-Seite) das Konto-Icon. */
export function PageHeader({ kicker, title, right, account = true }: { kicker?: string; title: string; right?: ReactNode; account?: boolean }) {
  return (
    <header className="flex items-end justify-between gap-3 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-3">
      <div className="min-w-0">
        {kicker && <div className="label">{kicker}</div>}
        <h1 className="text-[2.6rem] leading-[0.9]">{title}</h1>
      </div>
      {(right || account) && (
        <div className="flex shrink-0 items-end gap-2">
          {right}
          {account && <AccountButton />}
        </div>
      )}
    </header>
  )
}
