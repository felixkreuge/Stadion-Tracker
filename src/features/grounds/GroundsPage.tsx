import { useLiveQuery } from 'dexie-react-hooks'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import { PageHeader } from '../../components/ui/PageHeader'
import { Stamp } from '../../components/ui/Stamp'
import { Ticket } from '../../components/ui/Ticket'
import { db, visitGroundId, type Ground } from '../../lib/db/schema'

type VisitedGround = Ground & { visits: number; first: string }

export default function GroundsPage() {
  const [view, setView] = useState<'book' | 'map'>('book')
  const grounds = useLiveQuery(async () => {
    const [visits, gs] = await Promise.all([db.visits.toArray(), db.grounds.toArray()])
    const matches = await db.matches.bulkGet(visits.map((v) => v.matchId))
    const stats = new Map<string, { visits: number; first: string }>()
    visits.forEach((v, i) => {
      const m = matches[i]
      const gid = m ? visitGroundId(v, m) : undefined
      if (!m || !gid) return
      const s = stats.get(gid) ?? { visits: 0, first: m.kickoff }
      s.visits++
      if (m.kickoff < s.first) s.first = m.kickoff
      stats.set(gid, s)
    })
    return gs
      .filter((g) => stats.has(g.id))
      .map((g): VisitedGround => ({ ...g, ...stats.get(g.id)! }))
      .sort((a, b) => a.first.localeCompare(b.first))
  }, [])

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHeader kicker="Stempelheft" title="Grounds"
        right={<span className="mb-1 font-display text-5xl leading-none text-stamp">{grounds?.length ?? 0}</span>} />
      <div className="mx-4 grid grid-cols-2 gap-1 rounded-xl bg-carton p-1">
        {([['book', 'Stempelheft'], ['map', 'Karte']] as const).map(([v, label]) => (
          <button key={v} onClick={() => setView(v)}
            className={`rounded-lg py-2 font-display text-xl tracking-wider ${view === v ? 'bg-card text-ink shadow-ticket' : 'text-ink-soft'}`}>{label}</button>
        ))}
      </div>
      {view === 'map' ? (
        <div className="px-4"><GroundMap grounds={grounds ?? []} /></div>
      ) : (
        <div className="grid grid-cols-2 gap-3 px-4">
          {grounds?.map((g, i) => (
            <Ticket key={g.id} className="flex aspect-[4/5] flex-col items-center justify-between p-3 text-center" notch="78%">
              <span className="self-start font-mono text-[10px] tracking-[0.2em] text-ink-faint">#{String(i + 1).padStart(3, '0')}</span>
              <Stamp rotate={((i * 37) % 17) - 8} className="max-w-full px-2 py-1.5 text-[1.35rem] break-words">
                <span className="line-clamp-3">{g.name}</span>
              </Stamp>
              <div className="flex w-full flex-col">
                <span className="truncate text-xs text-ink-soft">{g.city ?? ' '}</span>
                <span className="font-mono text-[10px] text-ink-faint">
                  {new Date(g.first).toLocaleDateString('de-DE', { month: '2-digit', year: 'numeric' })} · {g.visits}×
                </span>
              </div>
            </Ticket>
          ))}
          {grounds && grounds.length === 0 && (
            <p className="col-span-2 rounded-xl border-2 border-dashed border-ink/15 px-4 py-8 text-center text-ink-soft">Noch keine Stempel. Jeder neue Ground bekommt hier seinen Abdruck.</p>
          )}
        </div>
      )}
    </div>
  )
}

function GroundMap({ grounds }: { grounds: VisitedGround[] }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const markers = useRef<maplibregl.Marker[]>([])

  useEffect(() => {
    if (!el.current) return
    map.current = new maplibregl.Map({
      container: el.current,
      style: 'https://tiles.openfreemap.org/styles/positron',
      center: [10.4, 51.1],
      zoom: 4.5,
      attributionControl: { compact: true },
    })
    return () => map.current?.remove()
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    markers.current.forEach((mk) => mk.remove())
    const located = grounds.filter((g) => g.lat != null && g.lng != null)
    markers.current = located.map((g) => {
      const dot = document.createElement('div')
      dot.className = 'h-4 w-4 rounded-full border-[3px] border-paper bg-stamp shadow-ticket'
      return new maplibregl.Marker({ element: dot })
        .setLngLat([g.lng!, g.lat!])
        .setPopup(new maplibregl.Popup({ offset: 10 }).setText(`${g.name} · ${g.visits}×`))
        .addTo(m)
    })
    if (located.length > 0) {
      const b = new maplibregl.LngLatBounds()
      located.forEach((g) => b.extend([g.lng!, g.lat!]))
      m.fitBounds(b, { padding: 40, maxZoom: 12, duration: 0 })
    }
  }, [grounds])

  const unlocated = grounds.filter((g) => g.lat == null).length
  return (
    <div className="flex flex-col gap-2">
      <div ref={el} className="ticket h-[60dvh] w-full overflow-hidden" style={{ ['--notch' as string]: '0px', filter: 'sepia(0.35) saturate(0.85)' }} />
      {unlocated > 0 && <p className="text-center font-mono text-xs text-ink-faint">{unlocated} Grounds ohne Koordinaten</p>}
    </div>
  )
}
