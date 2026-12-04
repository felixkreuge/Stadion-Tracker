import { format, startOfDay } from 'date-fns'
import { de as deFns } from 'date-fns/locale'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, Crosshair, MapPin, Plus } from 'lucide-react'
import { useState } from 'react'
import { DayPicker } from 'react-day-picker'
import { de } from 'react-day-picker/locale'
import { useNavigate } from 'react-router-dom'
import { BottomSheet } from '../../components/ui/BottomSheet'
import { Stamp } from '../../components/ui/Stamp'
import { Perforation, Ticket } from '../../components/ui/Ticket'
import { db, newId, type Ground, type GroundKind, type Match } from '../../lib/db/schema'
import { enqueue } from '../../lib/db/sync'
import { formatDistance, getPosition } from '../../lib/geo'
import { FIRST_SEASON } from '../../lib/ranges'
import { saveVisit } from '../../lib/visits'
import { findNearbyGrounds, type NearbyGround } from '../grounds/nearby'
import { MatchTicketHead, RatingInput } from './TrackSheet'
import { TravelKmEditor, VisitPhotos } from './VisitExtras'

const TODAY = new Date()
const OLDEST = new Date(1950, 0)
const KINDS: [GroundKind, string][] = [['pitch', 'Rasenplatz'], ['artificial', 'Kunstrasen'], ['stadium', 'Stadion'], ['arena', 'Halle']]

export default function QuickAdd() {
  const navigate = useNavigate()
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null)
  const [nearby, setNearby] = useState<NearbyGround[] | null>(null)
  const [locating, setLocating] = useState(false)
  const [gpsError, setGpsError] = useState<string | null>(null)
  const [ground, setGround] = useState<Ground | null>(null)
  const [newGroundName, setNewGroundName] = useState('')
  const [newGroundCity, setNewGroundCity] = useState('')
  const [newGroundKind, setNewGroundKind] = useState<GroundKind>('pitch')

  const [date, setDate] = useState(() => startOfDay(new Date()))
  const [dateOpen, setDateOpen] = useState(false)
  const [home, setHome] = useState('')
  const [away, setAway] = useState('')
  const [homeGoals, setHomeGoals] = useState('')
  const [awayGoals, setAwayGoals] = useState('')
  const [competition, setCompetition] = useState('')
  const [notes, setNotes] = useState('')
  const [rating, setRating] = useState(0)
  const [saved, setSaved] = useState<{ newGround: boolean; match: Match; groundName: string; visitId: string } | null>(null)

  const teamNames = useLiveQuery(async () => {
    const ms = await db.matches.filter((m) => m.source === 'manual').toArray()
    return [...new Set(ms.flatMap((m) => [m.homeName, m.awayName]))].sort()
  }, [])
  const competitions = useLiveQuery(async () => {
    const ms = await db.matches.filter((m) => m.source === 'manual').toArray()
    return [...new Set(ms.map((m) => m.competition).filter(Boolean) as string[])].sort()
  }, [])

  async function locate() {
    setGpsError(null)
    setLocating(true)
    try {
      const p = await getPosition()
      setPos(p)
      setNearby(await findNearbyGrounds(p.lat, p.lng))
    } catch (e) {
      setGpsError(e instanceof Error ? e.message : 'Standort nicht verfügbar')
      setNearby([])
    } finally {
      setLocating(false)
    }
  }

  async function save() {
    let g = ground
    if (!g) {
      g = { id: newId(), name: newGroundName.trim(), city: newGroundCity.trim() || undefined, kind: newGroundKind, lat: pos?.lat, lng: pos?.lng }
      await db.grounds.add(g)
      await enqueue('grounds', g.id)
    }
    const kickoff = new Date(date)
    kickoff.setHours(15)
    const match: Match = {
      id: newId(),
      kickoff: kickoff.toISOString(),
      homeName: home.trim(),
      awayName: away.trim(),
      homeGoals: homeGoals === '' ? undefined : Number(homeGoals),
      awayGoals: awayGoals === '' ? undefined : Number(awayGoals),
      groundId: g.id,
      competition: competition.trim() || undefined,
      source: 'manual',
    }
    await db.matches.add(match)
    await enqueue('matches', match.id)
    const r = await saveVisit(match, { notes, rating })
    setSaved({ newGround: r.newGround, match, groundName: g.name, visitId: r.visitId })
  }

  if (saved) {
    return (
      <div className="flex flex-col items-center gap-5 px-4 py-6 text-center">
        <div className="relative">
          <Ticket className="w-72"><MatchTicketHead match={saved.match} /></Ticket>
          <div className="absolute inset-0 flex items-center justify-center">
            <Stamp animate rotate={-12} className="bg-paper/85 text-4xl">{saved.newGround ? <>Neuer<br />Ground</> : <>Entwertet</>}</Stamp>
          </div>
        </div>
        <p className="text-ink-soft">{saved.newGround ? `${saved.groundName} ist jetzt in deinem Stempelheft.` : 'Wieder ein Spiel mehr.'}</p>
        <div className="flex w-full flex-col gap-3 text-left">
          <TravelKmEditor visitId={saved.visitId} />
          <VisitPhotos visitId={saved.visitId} />
        </div>
        <button className="btn btn-stamp w-full" onClick={() => navigate('/')}>Meine Spiele</button>
      </div>
    )
  }

  const groundReady = ground !== null || newGroundName.trim().length > 1
  const canSave = groundReady && home.trim() && away.trim()

  return (
    <div className="flex flex-col gap-4 px-4">
      <Ticket className="flex flex-col gap-3 p-4" notch="40px">
        <h2 className="flex items-center gap-2 text-2xl"><span className="font-mono text-sm text-stamp">01</span> Ground</h2>
        {ground ? (
          <div className="flex items-center gap-2">
            <MapPin size={18} className="text-stamp" />
            <span className="flex-1 font-semibold">{ground.name}{ground.city && <span className="font-normal text-ink-soft">, {ground.city}</span>}</span>
            <button className="btn-ghost text-stamp" onClick={() => setGround(null)}>Ändern</button>
          </div>
        ) : (
          <>
            <button className="btn" onClick={locate} disabled={locating}><Crosshair size={18} className={locating ? 'animate-spin' : ''} /> Grounds in meiner Nähe</button>
            {gpsError && <p className="text-sm text-stamp-dark">{gpsError} – leg den Ground einfach unten an.</p>}
            {nearby && nearby.length > 0 && (
              <ul className="divide-y divide-ink/10 rounded-xl bg-paper">
                {nearby.map((g) => (
                  <li key={g.id}>
                    <button className="flex w-full justify-between gap-2 px-3 py-2.5 text-left" onClick={() => setGround(g)}>
                      <span>{g.name}{g.city && <span className="text-ink-soft">, {g.city}</span>}</span>
                      <span className="font-mono text-xs text-ink-faint">{formatDistance(g.distanceM)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {nearby && nearby.length === 0 && !gpsError && <p className="text-sm text-ink-soft">Kein bekannter Ground im Umkreis von 5 km.</p>}
            <div className="flex flex-col gap-2 border-t-2 border-dashed border-ink/10 pt-3">
              <span className="label flex items-center gap-1"><Plus size={12} /> Neuer Ground{pos ? ' (an deinem Standort)' : ''}</span>
              <input className="input" placeholder="Name, z. B. Sportplatz Am Wald" value={newGroundName} onChange={(e) => setNewGroundName(e.target.value)} />
              <input className="input" placeholder="Ort" value={newGroundCity} onChange={(e) => setNewGroundCity(e.target.value)} />
              <div className="grid grid-cols-4 gap-1">
                {KINDS.map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setNewGroundKind(k)}
                    className={`rounded-lg border-2 py-1.5 text-xs font-semibold ${newGroundKind === k ? 'border-pitch bg-pitch text-paper' : 'border-ink/15 text-ink-soft'}`}>{label}</button>
                ))}
              </div>
            </div>
          </>
        )}
      </Ticket>

      <Ticket className="flex flex-col gap-3 p-4" notch="40px">
        <h2 className="flex items-center gap-2 text-2xl"><span className="font-mono text-sm text-stamp">02</span> Spiel</h2>
        <button type="button" className="input flex items-center gap-2 text-left" onClick={() => setDateOpen(true)}>
          <CalendarDays size={18} className="text-ink-faint" /> {format(date, 'EEEE, d. MMMM yyyy', { locale: deFns })}
        </button>
        <datalist id="teams">{teamNames?.map((t) => <option key={t} value={t} />)}</datalist>
        <datalist id="competitions">{competitions?.map((c) => <option key={c} value={c} />)}</datalist>
        <div className="grid grid-cols-[1fr_3.5rem] gap-2">
          <input className="input" list="teams" placeholder="Heim" value={home} onChange={(e) => setHome(e.target.value)} />
          <input className="input text-center font-display text-2xl" inputMode="numeric" placeholder="–" value={homeGoals} onChange={(e) => setHomeGoals(e.target.value.replace(/\D/g, ''))} />
          <input className="input" list="teams" placeholder="Gast" value={away} onChange={(e) => setAway(e.target.value)} />
          <input className="input text-center font-display text-2xl" inputMode="numeric" placeholder="–" value={awayGoals} onChange={(e) => setAwayGoals(e.target.value.replace(/\D/g, ''))} />
        </div>
        <input className="input" list="competitions" placeholder="Wettbewerb, z. B. Kreisliga A" value={competition} onChange={(e) => setCompetition(e.target.value)} />
        <Perforation className="!mx-0" />
        <div className="flex flex-col gap-1">
          <span className="label">Bewertung</span>
          <RatingInput value={rating} onChange={setRating} />
        </div>
        <textarea className="input" rows={3} placeholder="Notizen: Stimmung, Bratwurst, Bierpreis …" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Ticket>

      <button className="btn btn-stamp" disabled={!canSave} onClick={save}>Ticket abstempeln</button>

      <BottomSheet open={dateOpen} onClose={() => setDateOpen(false)} title="Datum">
        <div className="ticket flex justify-center p-2">
          <DayPicker mode="single" required locale={de} selected={date} weekStartsOn={1} captionLayout="dropdown"
            startMonth={OLDEST} endMonth={TODAY} defaultMonth={date} disabled={{ after: TODAY }}
            onSelect={(d) => { if (d) { setDate(startOfDay(d)); setDateOpen(false) } }} />
        </div>
        <p className="mt-3 text-center font-mono text-xs text-ink-soft">Auch alte Spiele – z. B. aus {FIRST_SEASON - 20} – lassen sich nachtragen.</p>
      </BottomSheet>
    </div>
  )
}
