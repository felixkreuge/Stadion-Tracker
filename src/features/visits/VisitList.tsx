import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../../lib/db/schema'

export default function VisitList() {
  const rows = useLiveQuery(async () => {
    const [visits, matches, grounds] = await Promise.all([db.visits.toArray(), db.matches.toArray(), db.grounds.toArray()])
    const mById = new Map(matches.map((m) => [m.id, m]))
    const gById = new Map(grounds.map((g) => [g.id, g]))
    return visits
      .map((v) => {
        const m = mById.get(v.matchId)
        return m ? { visit: v, match: m, ground: m.groundId ? gById.get(m.groundId) : undefined } : null
      })
      .filter((r) => r !== null)
      .sort((a, b) => b.match.kickoff.localeCompare(a.match.kickoff))
  }, [])
  const pending = useLiveQuery(() => db.outbox.count(), [])

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-bold">Meine Spiele</h1>
        {pending ? <span className="text-xs text-amber-400">{pending} nicht synchronisiert</span> : null}
      </div>
      {rows && rows.length === 0 && (
        <div className="card text-center text-neutral-400">
          Noch keine Spiele. <Link to="/add" className="text-green-500">Erstes Spiel erfassen</Link>
        </div>
      )}
      {rows?.map(({ visit, match, ground }) => (
        <article key={visit.id} className="card">
          <div className="flex justify-between text-xs text-neutral-400">
            <span>{new Date(match.kickoff).toLocaleDateString('de-DE')}</span>
            <span>{match.competition}</span>
          </div>
          <div className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 font-medium">
            <span>{match.homeName}</span><span>{match.homeGoals ?? '–'}</span>
            <span>{match.awayName}</span><span>{match.awayGoals ?? '–'}</span>
          </div>
          {ground && <div className="mt-1 text-sm text-neutral-400">📍 {ground.name}{ground.city ? `, ${ground.city}` : ''}</div>}
          {visit.notes && <p className="mt-2 text-sm text-neutral-300">{visit.notes}</p>}
        </article>
      ))}
    </div>
  )
}
