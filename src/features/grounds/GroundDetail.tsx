import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Camera, Crosshair, MapPin, Route, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Crest } from '../../components/ui/Crest'
import { GroundPhoto } from '../../components/ui/GroundPhoto'
import { Stamp } from '../../components/ui/Stamp'
import { Perforation, Ticket } from '../../components/ui/Ticket'
import { db } from '../../lib/db/schema'
import { getPosition } from '../../lib/geo'
import { formatKm, travelKmBetween, useHome } from '../../lib/home'
import { deletePhoto, uploadVisitPhoto, usePhotoUrls } from '../../lib/photos'
import { supabase } from '../../lib/supabase/client'
import { GroundMap } from './GroundMap'
import { useVisitedGrounds } from './useVisitedGrounds'

export default function GroundDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const home = useHome()
  const data = useVisitedGrounds()
  const ground = useLiveQuery(() => (id ? db.grounds.get(id) : undefined), [id])
  const stats = data?.grounds.find((g) => g.id === id)
  const visits = useMemo(() => [...(data?.byGround.get(id ?? '') ?? [])].reverse(), [data, id])
  const visitIds = useMemo(() => visits.map((v) => v.visit.id), [visits])
  const photos = useLiveQuery(() => db.photos.where('visitId').anyOf(visitIds).toArray(), [visitIds.join()])
  const urls = usePhotoUrls(useMemo(() => (photos ?? []).map((p) => p.path), [photos]))
  const cover = photos?.length ? urls[photos[photos.length - 1].path] : undefined

  if (!ground) return <p className="p-6 font-mono text-sm text-ink-faint">Lade …</p>
  const km = home && ground.lat != null && ground.lng != null ? travelKmBetween(home, ground.lat, ground.lng) / 2 : null

  return (
    <div className="flex flex-col gap-4 pb-8">
      <div className="relative">
        <GroundPhoto src={cover ?? ground.photoUrl} kind={ground.kind} className="h-64" alt={ground.name} />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent" />
        <button onClick={() => navigate(-1)} aria-label="Zurück"
          className="absolute top-[calc(.75rem+env(safe-area-inset-top))] left-3 rounded-full bg-paper/90 p-2 shadow-ticket"><ArrowLeft size={20} /></button>
        <div className="absolute right-4 bottom-3 left-4 text-paper">
          {stats && <div className="font-mono text-[11px] tracking-[0.2em] opacity-80">GROUND #{String(stats.no).padStart(3, '0')}</div>}
          <h1 className="text-5xl leading-[0.9]">{ground.name}</h1>
          <div className="mt-1 flex items-center gap-1 text-sm opacity-90"><MapPin size={14} />{ground.city ?? 'Ort unbekannt'}</div>
        </div>
        {stats && (
          <div className="absolute top-[calc(.75rem+env(safe-area-inset-top))] right-3">
            <Stamp rotate={8} className="bg-paper/85 text-xl">{stats.visits}× dabei</Stamp>
          </div>
        )}
      </div>
      {!cover && ground.photoCredit && <p className="-mt-3 px-4 text-right font-mono text-[9px] text-ink-faint">{ground.photoCredit}</p>}

      <div className="grid grid-cols-3 gap-2 px-4">
        <Fact label="Erstbesuch" value={stats ? new Date(stats.first).toLocaleDateString('de-DE', { month: '2-digit', year: 'numeric' }) : '–'} />
        <Fact label="Zuletzt" value={stats ? new Date(stats.last).toLocaleDateString('de-DE', { month: '2-digit', year: 'numeric' }) : '–'} />
        <Fact label="Von zu Hause" value={km != null ? formatKm(km) : home ? '?' : '–'} />
      </div>

      <section className="flex flex-col gap-2 px-4">
        {ground.lat != null && ground.lng != null ? (
          <GroundMap grounds={[{ ...ground, visited: true, visits: stats?.visits }]} home={home} className="h-48" />
        ) : (
          <LocationFix groundId={ground.id} />
        )}
      </section>

      <section className="flex flex-col gap-2 px-4">
        <h2 className="text-3xl">Meine Fotos</h2>
        {photos && photos.length > 0 ? (
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p) => (
              <div key={p.id} className="group relative aspect-square overflow-hidden rounded-lg bg-carton">
                {urls[p.path] && <img src={urls[p.path]} alt="" className="h-full w-full object-cover" loading="lazy" />}
                <button aria-label="Foto löschen" onClick={() => { if (confirm('Foto löschen?')) void deletePhoto(p.id) }}
                  className="absolute top-1 right-1 rounded-full bg-ink/60 p-1 text-paper"><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-soft">Noch keine eigenen Fotos – füg unten bei einem Besuch eins hinzu.</p>
        )}
      </section>

      <section className="flex flex-col gap-2 px-4">
        <h2 className="text-3xl">Besuche hier</h2>
        {visits.map(({ visit, match }) => (
          <Ticket key={visit.id} notch="50%" className="overflow-hidden">
            <div className="flex items-center gap-2 px-3 pt-3">
              <span className="font-mono text-[11px] text-ink-faint">{new Date(match.kickoff).toLocaleDateString('de-DE')}</span>
              <span className="truncate font-mono text-[11px] text-ink-faint uppercase">· {match.competition ?? 'Freundschaftsspiel'}</span>
            </div>
            <div className="grid grid-cols-[1fr_auto] items-center gap-2 px-3 pb-2">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="flex items-center gap-2"><Crest name={match.homeName} src={match.homeLogo} size={20} /><span className="truncate text-sm font-semibold">{match.homeName}</span></span>
                <span className="flex items-center gap-2"><Crest name={match.awayName} src={match.awayLogo} size={20} /><span className="truncate text-sm font-semibold">{match.awayName}</span></span>
              </div>
              <span className="font-display text-3xl">{match.homeGoals ?? '–'}:{match.awayGoals ?? '–'}</span>
            </div>
            <Perforation />
            <div className="flex items-center justify-between px-3 py-2">
              <span className="flex items-center gap-1 font-mono text-xs text-ink-soft">
                <Route size={13} />{visit.travelKm != null ? `${formatKm(visit.travelKm)} gefahren` : 'km unbekannt'}
              </span>
              <PhotoButton visitId={visit.id} />
            </div>
          </Ticket>
        ))}
      </section>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Ticket className="px-2 py-2.5 text-center" notch="50%">
      <div className="font-display text-2xl leading-none">{value}</div>
      <div className="label mt-1 !text-[9px]">{label}</div>
    </Ticket>
  )
}

export function PhotoButton({ visitId, label = 'Foto' }: { visitId: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        setBusy(true)
        setError(await uploadVisitPhoto(visitId, f))
        setBusy(false)
      }} />
      <button className="btn-ghost text-stamp" disabled={busy} onClick={() => input.current?.click()}>
        <Camera size={16} className={busy ? 'animate-pulse' : ''} /> {busy ? 'Lädt …' : label}
      </button>
      {error && <span className="text-xs text-stamp-dark">{error}</span>}
    </>
  )
}

/** Ground ohne genaue Lage: per GPS vor Ort oder Tipp auf die Karte festlegen. */
function LocationFix({ groundId }: { groundId: string }) {
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save(lat: number, lng: number) {
    if (!supabase) return
    const { data, error } = await supabase.rpc('set_ground_location', { p_id: groundId, lat, lng })
    if (error) return setMsg(error.message)
    if (!data) return setMsg('Für diesen Ground ist schon eine Lage hinterlegt.')
    await db.grounds.update(groundId, { lat, lng })
    setMsg(null)
  }
  return (
    <Ticket className="flex flex-col gap-2 p-4" notch="50%">
      <p className="text-sm text-ink-soft">Für diesen Ground ist noch keine genaue Lage bekannt – deshalb fehlt er auf der Karte und bei den Kilometern.</p>
      <button className="btn" disabled={busy} onClick={async () => {
        setBusy(true)
        try { const p = await getPosition(); await save(p.lat, p.lng) } catch { setMsg('Standort nicht verfügbar') }
        setBusy(false)
      }}><Crosshair size={18} /> Ich bin gerade hier</button>
      {msg && <p className="text-sm text-stamp-dark">{msg}</p>}
    </Ticket>
  )
}
