import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GroundPhoto } from '../../components/ui/GroundPhoto'
import { PageHeader } from '../../components/ui/PageHeader'
import { Stamp } from '../../components/ui/Stamp'
import { Ticket } from '../../components/ui/Ticket'
import { allMappedGrounds, leagueGrounds, refreshLocalGrounds } from '../../lib/db/pull'
import type { Ground } from '../../lib/db/schema'
import { useHome } from '../../lib/home'
import { useGroundPhotos, usePhotoUrls } from '../../lib/photos'
import { GroundMap, type MapGround } from './GroundMap'
import { useVisitedGrounds, type VisitedGround } from './useVisitedGrounds'

const LEAGUE_ORDER = ['Bundesliga', '2. Bundesliga', '3. Liga']

export default function GroundsPage() {
  const navigate = useNavigate()
  const [view, setView] = useState<'book' | 'map'>('book')
  const data = useVisitedGrounds()
  const grounds = useMemo(() => data?.grounds ?? [], [data])
  const ownPhotos = useGroundPhotos()
  const coverPaths = useMemo(() => grounds.map((g) => ownPhotos?.get(g.id)?.[0]).filter((p): p is string => !!p), [grounds, ownPhotos])
  const ownUrls = usePhotoUrls(coverPaths)

  // neue Koordinaten/Fotos vom Server holen
  useEffect(() => { void refreshLocalGrounds() }, [])

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHeader kicker="Stempelheft" title="Grounds"
        right={<span className="mb-1 font-display text-5xl leading-none text-stamp">{grounds.length}</span>} />
      <div className="mx-4 grid grid-cols-2 gap-1 rounded-xl bg-carton p-1">
        {([['book', 'Stempelheft'], ['map', 'Karte']] as const).map(([v, label]) => (
          <button key={v} onClick={() => setView(v)}
            className={`rounded-lg py-2 font-display text-xl tracking-wider ${view === v ? 'bg-card text-ink shadow-ticket' : 'text-ink-soft'}`}>{label}</button>
        ))}
      </div>

      {view === 'map' ? (
        <MapView visited={grounds} onOpen={(id) => navigate(`/grounds/${id}`)} />
      ) : (
        <>
          <LeagueProgress visited={grounds} />
          <div className="grid grid-cols-2 gap-3 px-4">
            {grounds.map((g) => (
              <GroundTicket key={g.id} g={g} photo={ownUrls[ownPhotos?.get(g.id)?.[0] ?? ''] ?? g.photoUrl}
                onClick={() => navigate(`/grounds/${g.id}`)} />
            ))}
            {data && grounds.length === 0 && (
              <p className="col-span-2 rounded-xl border-2 border-dashed border-ink/15 px-4 py-8 text-center text-ink-soft">
                Noch keine Stempel. Jeder neue Ground bekommt hier seinen Abdruck.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function GroundTicket({ g, photo, onClick }: { g: VisitedGround; photo?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="text-left transition active:scale-[.98]">
      <Ticket className="flex flex-col overflow-hidden" notch="62%">
        <div className="relative">
          <GroundPhoto src={photo} kind={g.kind} className="aspect-[4/3]" alt={g.name} />
          <span className="absolute top-1.5 left-2 rounded bg-ink/70 px-1.5 font-mono text-[10px] tracking-[0.15em] text-paper">
            #{String(g.no).padStart(3, '0')}
          </span>
        </div>
        <div className="perforation mx-3" />
        <div className="relative flex min-h-[4.5rem] flex-col justify-end p-2.5 pt-3">
          <div className="absolute -top-6 right-1.5">
            <Stamp rotate={((g.no * 37) % 15) - 9} className="bg-card/80 px-1.5 py-0.5 text-[13px]">
              {new Date(g.first).toLocaleDateString('de-DE', { month: '2-digit', year: '2-digit' })}
            </Stamp>
          </div>
          <span className="line-clamp-2 font-display text-xl leading-[1.05]">{g.name}</span>
          <span className="truncate font-mono text-[10px] text-ink-faint">{g.city ?? ' '} · {g.visits}×</span>
        </div>
      </Ticket>
    </button>
  )
}

/** „14/18 Bundesliga-Stadien“ – aktuelle Heimstadien je Liga. */
function LeagueProgress({ visited }: { visited: VisitedGround[] }) {
  const [leagues, setLeagues] = useState<Map<string, Set<string>> | null>(null)
  useEffect(() => { void leagueGrounds().then(setLeagues) }, [])
  const seen = useMemo(() => new Set(visited.map((g) => g.id)), [visited])
  if (!leagues?.size) return null
  const rows = [...leagues.entries()]
    .sort((a, b) => (LEAGUE_ORDER.indexOf(a[0]) + 1 || 99) - (LEAGUE_ORDER.indexOf(b[0]) + 1 || 99) || a[0].localeCompare(b[0]))
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-1">
      {rows.map(([league, ids]) => {
        const done = [...ids].filter((id) => seen.has(id)).length
        const full = done === ids.size
        return (
          <Ticket key={league} className="w-40 shrink-0 p-3" notch="50%">
            <div className="truncate font-mono text-[10px] tracking-[0.15em] text-ink-faint uppercase">{league}</div>
            <div className={`font-display text-3xl leading-none ${full ? 'text-stamp' : ''}`}>
              {done}<span className="text-ink-faint">/{ids.size}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-carton">
              <div className={`h-full rounded-full ${full ? 'bg-stamp' : 'bg-pitch'}`} style={{ width: `${(done / ids.size) * 100}%` }} />
            </div>
          </Ticket>
        )
      })}
    </div>
  )
}

function MapView({ visited, onOpen }: { visited: VisitedGround[]; onOpen: (id: string) => void }) {
  const home = useHome()
  const [showAll, setShowAll] = useState(false)
  const [others, setOthers] = useState<Ground[]>([])
  useEffect(() => { if (showAll && !others.length) void allMappedGrounds().then(setOthers) }, [showAll, others.length])

  const mapGrounds = useMemo<MapGround[]>(() => {
    const seen = new Set(visited.map((g) => g.id))
    return [
      ...visited.map((g) => ({ ...g, visited: true })),
      ...(showAll ? others.filter((g) => !seen.has(g.id)).map((g) => ({ ...g, visited: false })) : []),
    ]
  }, [visited, others, showAll])

  const missing = visited.filter((g) => g.lat == null)
  return (
    <div className="flex flex-col gap-2 px-4">
      <GroundMap grounds={mapGrounds} onOpen={onOpen} home={home} />
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-3 font-mono text-[11px] text-ink-soft">
          <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-full border-2 border-card bg-stamp" /> besucht</span>
          {showAll && <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full border-2 border-ink-faint bg-card" /> offen</span>}
          {home && <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-full border-2 border-card bg-pitch" /> zu Hause</span>}
        </span>
        <button className="btn-ghost" onClick={() => setShowAll((s) => !s)}>
          {showAll ? <EyeOff size={16} /> : <Eye size={16} />} {showAll ? 'Nur besuchte' : 'Alle Stadien'}
        </button>
      </div>
      {missing.length > 0 && (
        <p className="text-center font-mono text-[11px] text-ink-faint">
          {missing.length} Ground{missing.length > 1 ? 's' : ''} noch ohne genaue Lage – lässt sich auf der Detailseite setzen.
        </p>
      )}
    </div>
  )
}
