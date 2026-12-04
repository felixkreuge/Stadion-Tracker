import { useLiveQuery } from 'dexie-react-hooks'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef } from 'react'
import { db, type Ground } from '../../lib/db/schema'

type VisitedGround = Ground & { visits: number; first: string }

export default function GroundsPage() {
  const grounds = useLiveQuery(async () => {
    const [visits, matches, gs] = await Promise.all([db.visits.toArray(), db.matches.toArray(), db.grounds.toArray()])
    const mById = new Map(matches.map((m) => [m.id, m]))
    const stats = new Map<string, { visits: number; first: string }>()
    for (const v of visits) {
      const m = mById.get(v.matchId)
      if (!m?.groundId) continue
      const s = stats.get(m.groundId) ?? { visits: 0, first: m.kickoff }
      s.visits++
      if (m.kickoff < s.first) s.first = m.kickoff
      stats.set(m.groundId, s)
    }
    return gs
      .filter((g) => stats.has(g.id))
      .map((g): VisitedGround => ({ ...g, ...stats.get(g.id)! }))
      .sort((a, b) => b.first.localeCompare(a.first))
  }, [])

  return (
    <div className="flex flex-col gap-3 p-4">
      <h1 className="text-xl font-bold">Meine Grounds <span className="text-neutral-400">({grounds?.length ?? 0})</span></h1>
      <GroundMap grounds={grounds ?? []} />
      <ul className="flex flex-col gap-2">
        {grounds?.map((g) => (
          <li key={g.id} className="card flex justify-between">
            <span>{g.name}{g.city ? <span className="text-neutral-400">, {g.city}</span> : null}</span>
            <span className="text-sm text-neutral-400">{g.visits}×</span>
          </li>
        ))}
      </ul>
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
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [10.4, 51.1],
      zoom: 4.5,
    })
    return () => map.current?.remove()
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    markers.current.forEach((mk) => mk.remove())
    const located = grounds.filter((g) => g.lat != null && g.lng != null)
    markers.current = located.map((g) =>
      new maplibregl.Marker({ color: '#16a34a' })
        .setLngLat([g.lng!, g.lat!])
        .setPopup(new maplibregl.Popup().setText(`${g.name} · ${g.visits}×`))
        .addTo(m),
    )
    if (located.length > 0) {
      const b = new maplibregl.LngLatBounds()
      located.forEach((g) => b.extend([g.lng!, g.lat!]))
      m.fitBounds(b, { padding: 40, maxZoom: 12, duration: 0 })
    }
  }, [grounds])

  return <div ref={el} className="h-72 w-full overflow-hidden rounded-xl" />
}
