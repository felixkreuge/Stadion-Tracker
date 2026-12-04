import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, newId, type Ground, type GroundKind } from '../../lib/db/schema'
import { enqueue, flushOutbox } from '../../lib/db/sync'
import { formatDistance, getPosition } from '../../lib/geo'
import { findNearbyGrounds, type NearbyGround } from '../grounds/nearby'

const today = () => new Date().toISOString().slice(0, 10)

export default function QuickAdd() {
  const navigate = useNavigate()
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null)
  const [nearby, setNearby] = useState<NearbyGround[] | null>(null)
  const [gpsError, setGpsError] = useState<string | null>(null)
  const [ground, setGround] = useState<Ground | null>(null)
  const [newGroundName, setNewGroundName] = useState('')
  const [newGroundCity, setNewGroundCity] = useState('')
  const [newGroundKind, setNewGroundKind] = useState<GroundKind>('pitch')

  const [date, setDate] = useState(today())
  const [home, setHome] = useState('')
  const [away, setAway] = useState('')
  const [homeGoals, setHomeGoals] = useState('')
  const [awayGoals, setAwayGoals] = useState('')
  const [competition, setCompetition] = useState('')
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState<{ newGround: boolean } | null>(null)

  const teamNames = useLiveQuery(async () => {
    const ms = await db.matches.toArray()
    return [...new Set(ms.flatMap((m) => [m.homeName, m.awayName]))].sort()
  }, [])
  const competitions = useLiveQuery(async () => {
    const ms = await db.matches.toArray()
    return [...new Set(ms.map((m) => m.competition).filter(Boolean) as string[])].sort()
  }, [])

  async function locate() {
    setGpsError(null)
    try {
      const p = await getPosition()
      setPos(p)
      setNearby(await findNearbyGrounds(p.lat, p.lng))
    } catch (e) {
      setGpsError(e instanceof Error ? e.message : 'Standort nicht verfügbar')
      setNearby([])
    }
  }

  async function save() {
    let g = ground
    if (!g) {
      g = { id: newId(), name: newGroundName.trim(), city: newGroundCity.trim() || undefined, kind: newGroundKind, lat: pos?.lat, lng: pos?.lng }
      await db.grounds.add(g)
      await enqueue('grounds', g.id)
    }
    const earlierAtGround = await db.matches.where('groundId').equals(g.id).toArray()
    const visitedMatchIds = new Set((await db.visits.toArray()).map((v) => v.matchId))
    const newGround = !earlierAtGround.some((m) => visitedMatchIds.has(m.id))

    const matchId = newId()
    await db.matches.add({
      id: matchId,
      kickoff: new Date(`${date}T15:00:00`).toISOString(),
      homeName: home.trim(),
      awayName: away.trim(),
      homeGoals: homeGoals === '' ? undefined : Number(homeGoals),
      awayGoals: awayGoals === '' ? undefined : Number(awayGoals),
      groundId: g.id,
      competition: competition.trim() || undefined,
      source: 'manual',
    })
    await enqueue('matches', matchId)
    const visitId = newId()
    await db.visits.add({ id: visitId, matchId, notes: notes.trim() || undefined, createdAt: new Date().toISOString() })
    await enqueue('visits', visitId)
    void flushOutbox()
    setSaved({ newGround })
  }

  if (saved) {
    return (
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <div className="text-6xl">{saved.newGround ? '🏟️' : '✅'}</div>
        <h2 className="text-2xl font-bold">{saved.newGround ? 'Neuer Ground!' : 'Spiel gespeichert'}</h2>
        <p className="text-neutral-400">{saved.newGround ? `${ground?.name ?? newGroundName} ist jetzt in deiner Sammlung.` : 'Wieder ein Besuch mehr.'}</p>
        <button className="btn" onClick={() => navigate('/')}>Zu meinen Spielen</button>
      </div>
    )
  }

  const groundReady = ground !== null || newGroundName.trim().length > 1
  const canSave = groundReady && home.trim() && away.trim() && date

  return (
    <div className="flex flex-col gap-4 p-4">
      <h1 className="text-xl font-bold">Amateurspiel erfassen</h1>

      <section className="card flex flex-col gap-3">
        <h2 className="font-semibold">1 · Ground</h2>
        {ground ? (
          <div className="flex items-center justify-between">
            <span>📍 {ground.name}{ground.city ? `, ${ground.city}` : ''}</span>
            <button className="text-sm text-green-500" onClick={() => setGround(null)}>ändern</button>
          </div>
        ) : (
          <>
            <button className="btn" onClick={locate}>📡 Grounds in meiner Nähe</button>
            {gpsError && <p className="text-sm text-amber-400">{gpsError} – Ground einfach unten anlegen.</p>}
            {nearby && nearby.length > 0 && (
              <ul className="flex flex-col divide-y divide-neutral-800">
                {nearby.map((g) => (
                  <li key={g.id}>
                    <button className="flex w-full justify-between py-2 text-left" onClick={() => setGround(g)}>
                      <span>{g.name}{g.city ? <span className="text-neutral-400">, {g.city}</span> : null}</span>
                      <span className="text-sm text-neutral-400">{formatDistance(g.distanceM)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {nearby && nearby.length === 0 && !gpsError && <p className="text-sm text-neutral-400">Kein bekannter Ground im Umkreis von 5 km.</p>}
            <details open={nearby !== null}>
              <summary className="cursor-pointer text-sm text-neutral-400">Neuen Ground anlegen{pos ? ' (aktueller Standort)' : ''}</summary>
              <div className="mt-2 flex flex-col gap-2">
                <input className="input" placeholder="Name, z.B. Sportplatz Am Wald" value={newGroundName} onChange={(e) => setNewGroundName(e.target.value)} />
                <input className="input" placeholder="Ort" value={newGroundCity} onChange={(e) => setNewGroundCity(e.target.value)} />
                <select className="input" value={newGroundKind} onChange={(e) => setNewGroundKind(e.target.value as GroundKind)}>
                  <option value="pitch">Sportplatz (Rasen)</option>
                  <option value="artificial">Kunstrasen</option>
                  <option value="stadium">Stadion</option>
                  <option value="arena">Halle/Arena</option>
                </select>
              </div>
            </details>
          </>
        )}
      </section>

      <section className="card flex flex-col gap-3">
        <h2 className="font-semibold">2 · Spiel</h2>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <datalist id="teams">{teamNames?.map((t) => <option key={t} value={t} />)}</datalist>
        <datalist id="competitions">{competitions?.map((c) => <option key={c} value={c} />)}</datalist>
        <div className="grid grid-cols-[1fr_4rem] gap-2">
          <input className="input" list="teams" placeholder="Heim" value={home} onChange={(e) => setHome(e.target.value)} />
          <input className="input text-center" inputMode="numeric" placeholder="–" value={homeGoals} onChange={(e) => setHomeGoals(e.target.value.replace(/\D/g, ''))} />
          <input className="input" list="teams" placeholder="Gast" value={away} onChange={(e) => setAway(e.target.value)} />
          <input className="input text-center" inputMode="numeric" placeholder="–" value={awayGoals} onChange={(e) => setAwayGoals(e.target.value.replace(/\D/g, ''))} />
        </div>
        <input className="input" list="competitions" placeholder="Wettbewerb, z.B. Kreisliga A" value={competition} onChange={(e) => setCompetition(e.target.value)} />
        <textarea className="input" rows={3} placeholder="Notizen (Stimmung, Bratwurst, Bierpreis …)" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </section>

      <button className="btn py-3 text-lg" disabled={!canSave} onClick={save}>Speichern</button>
    </div>
  )
}
