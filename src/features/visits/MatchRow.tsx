import { Star } from 'lucide-react'
import { Crest } from '../../components/ui/Crest'
import type { Match } from '../../lib/db/schema'
import { toggleFavorite } from '../../lib/favorites'

const kickoffTime = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

function Team({ name, logo, fav }: { name: string; logo?: string; fav: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Crest name={name} src={logo} size={26} />
      <span className="truncate font-medium">{name}</span>
      <span
        role="button"
        tabIndex={0}
        aria-label={fav ? `${name} als Favorit entfernen` : `${name} als Favorit markieren`}
        className="-m-1.5 shrink-0 p-1.5"
        onClick={(e) => { e.stopPropagation(); void toggleFavorite(name) }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); void toggleFavorite(name) } }}
      >
        <Star size={15} className={fav ? 'fill-gold text-gold' : 'text-ink/20'} />
      </span>
    </div>
  )
}

export function MatchRow({ match, favs, visited, onPick }: { match: Match; favs: Set<string>; visited: boolean; onPick: () => void }) {
  const played = match.homeGoals != null
  return (
    <button onClick={onPick} disabled={visited}
      className="grid w-full grid-cols-[3rem_1fr_auto] items-center gap-2 px-3 py-2.5 text-left transition active:bg-ink/5 disabled:opacity-60">
      <span className="font-mono text-xs text-ink-faint">{kickoffTime(match.kickoff)}</span>
      <span className="flex min-w-0 flex-col gap-1">
        <Team name={match.homeName} logo={match.homeLogo} fav={favs.has(match.homeName)} />
        <Team name={match.awayName} logo={match.awayLogo} fav={favs.has(match.awayName)} />
      </span>
      <span className="flex flex-col items-end">
        {visited ? (
          <span className="stamp px-1.5 py-0.5 text-sm" style={{ rotate: '-6deg' }}>dabei</span>
        ) : (
          <span className={`flex flex-col items-center font-display text-2xl leading-[1.05] ${played ? 'text-ink' : 'text-ink-faint'}`}>
            <span>{played ? match.homeGoals : '–'}</span>
            <span>{played ? match.awayGoals : '–'}</span>
          </span>
        )}
      </span>
    </button>
  )
}
