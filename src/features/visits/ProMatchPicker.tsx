import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, newId, type Match } from '../../lib/db/schema'
import { matchesOnDay } from '../../lib/db/pull'
import { enqueue, flushOutbox } from '../../lib/db/sync'

const today = () => new Date().toISOString().slice(0, 10)

export default function ProMatchPicker() {
  const navigate = useNavigate()
  const [day, setDay] = useState(today())
  const [loaded, setLoaded] = useState<{ day: string; matches: Match[] } | null>(null)
  const matches = loaded?.day === day ? loaded.matches : null
  const [filter, setFilter] = useState('')
  const [saved, setSaved] = useState<{ match: Match; newGround: boolean } | null>(null)
  const visitedMatchIds = useLiveQuery(async () => new Set((await db.visits.toArray()).map((v) => v.matchId)), [])

  useEffect(() => {
    let active = true
    matchesOnDay(day).then((ms) => active && setLoaded({ day, matches: ms }))
    return () => { active = false }
  }, [day])

  const grouped = useMemo(() => {
    const f = filter.trim().toLowerCase()
    const list = (matches ?? []).filter((m) => !f || m.homeName.toLowerCase().includes(f) || m.awayName.toLowerCase().includes(f))
    const groups = new Map<string, Match[]>()
    list.forEach((m) => groups.set(m.competition ?? 'Sonstige', [...(groups.get(m.competition ?? 'Sonstige') ?? []), m]))
    return [...groups.entries()]
  }, [matches, filter])

  async function pick(m: Match) {
    const visits = await db.visits.toArray()
    const visitedIds = new Set(visits.map((v) => v.matchId))
    const atGround = m.groundId ? await db.matches.where('groundId').equals(m.groundId).toArray() : []
    const newGround = !!m.groundId && !atGround.some((x) => visitedIds.has(x.id))
    const id = newId()
    await db.visits.add({ id, matchId: m.id, createdAt: new Date().toISOString() })
    await enqueue('visits', id)
    void flushOutbox()
    setSaved({ match: m, newGround })
  }

  if (saved) {
    return (
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <div className="text-6xl">{saved.newGround ? '🏟️' : '✅'}</div>
        <h2 className="text-2xl font-bold">{saved.newGround ? 'Neuer Ground!' : 'Spiel gespeichert'}</h2>
        <p className="text-neutral-400">{saved.match.homeName} – {saved.match.awayName}</p>
        <button className="btn" onClick={() => navigate('/')}>Zu meinen Spielen</button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
      <input className="input" placeholder="Verein filtern" value={filter} onChange={(e) => setFilter(e.target.value)} />
      {matches === null && <p className="text-neutral-400">Lade Spiele …</p>}
      {matches?.length === 0 && (
        <p className="card text-sm text-neutral-400">
          Keine Spiele an diesem Tag gefunden{navigator.onLine ? '' : ' (offline – nur bereits geladene Tage verfügbar)'}.
          Fehlt ein Spiel? Unter „Amateur / manuell“ selbst eintragen.
        </p>
      )}
      {grouped.map(([comp, list]) => (
        <section key={comp} className="card">
          <h3 className="mb-1 text-sm font-semibold text-green-500">{comp}</h3>
          <ul className="divide-y divide-neutral-800">
            {list.map((m) => {
              const visited = visitedMatchIds?.has(m.id)
              return (
                <li key={m.id}>
                  <button className="flex w-full items-center justify-between gap-2 py-2 text-left disabled:opacity-50" disabled={visited} onClick={() => pick(m)}>
                    <span className="flex-1">
                      {m.homeName} – {m.awayName}
                      <span className="block text-xs text-neutral-400">
                        {new Date(m.kickoff).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </span>
                    <span className="text-sm">{visited ? '✓ dabei' : m.homeGoals != null ? `${m.homeGoals}:${m.awayGoals}` : '–:–'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
