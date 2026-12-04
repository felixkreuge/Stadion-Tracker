import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db/schema'
import { seasonOf } from '../../lib/season'

export default function StatsPage() {
  const s = useLiveQuery(async () => {
    const [visits, matches] = await Promise.all([db.visits.toArray(), db.matches.toArray()])
    const mById = new Map(matches.map((m) => [m.id, m]))
    const seen = visits.map((v) => mById.get(v.matchId)).filter((m) => m !== undefined)
    const grounds = new Set(seen.map((m) => m.groundId).filter(Boolean))
    const goals = seen.reduce((sum, m) => sum + (m.homeGoals ?? 0) + (m.awayGoals ?? 0), 0)
    const perSeason = new Map<string, number>()
    seen.forEach((m) => perSeason.set(seasonOf(m.kickoff), (perSeason.get(seasonOf(m.kickoff)) ?? 0) + 1))
    return {
      matches: seen.length,
      grounds: grounds.size,
      goals,
      avgGoals: seen.length ? goals / seen.length : 0,
      perSeason: [...perSeason.entries()].sort((a, b) => b[0].localeCompare(a[0])),
    }
  }, [])

  if (!s) return null
  const tiles = [
    ['Spiele', s.matches],
    ['Grounds', s.grounds],
    ['Tore gesehen', s.goals],
    ['Tore/Spiel', s.avgGoals.toFixed(2)],
  ] as const

  return (
    <div className="flex flex-col gap-4 p-4">
      <h1 className="text-xl font-bold">Statistik</h1>
      <div className="grid grid-cols-2 gap-3">
        {tiles.map(([label, value]) => (
          <div key={label} className="card">
            <div className="text-3xl font-bold">{value}</div>
            <div className="text-sm text-neutral-400">{label}</div>
          </div>
        ))}
      </div>
      <section className="card">
        <h2 className="mb-2 font-semibold">Spiele pro Saison</h2>
        {s.perSeason.length === 0 && <p className="text-sm text-neutral-400">Noch keine Daten.</p>}
        {s.perSeason.map(([season, n]) => (
          <div key={season} className="flex justify-between py-1"><span>{season}</span><span>{n}</span></div>
        ))}
      </section>
    </div>
  )
}
