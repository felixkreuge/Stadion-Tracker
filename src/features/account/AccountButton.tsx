import { UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'

/** Konto-Icon oben rechts im Seitenkopf. */
export function AccountButton() {
  return (
    <Link to="/account" aria-label="Konto" className="mb-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card text-ink-soft shadow-ticket">
      <UserRound size={20} />
    </Link>
  )
}
