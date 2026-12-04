import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Route, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { db } from '../../lib/db/schema'
import { formatKm, setManualTravelKm, useHome } from '../../lib/home'
import { deletePhoto, usePhotoUrls } from '../../lib/photos'
import { PhotoButton } from '../grounds/GroundDetail'

/** Reisekilometer eines Besuchs anzeigen und von Hand korrigieren (z. B. Umweg, Zug statt Auto). */
export function TravelKmEditor({ visitId }: { visitId: string }) {
  const visit = useLiveQuery(() => db.visits.get(visitId), [visitId])
  const home = useHome()
  const [edit, setEdit] = useState<string | null>(null)
  if (!visit) return null
  return (
    <div className="flex items-center gap-2 rounded-xl bg-card px-3 py-2.5">
      <Route size={18} className="shrink-0 text-pitch" />
      {edit != null ? (
        <form className="flex flex-1 items-center gap-2" onSubmit={async (e) => {
          e.preventDefault()
          await setManualTravelKm(visitId, edit.trim() === '' ? null : Math.max(0, Math.round(Number(edit.replace(',', '.')))))
          setEdit(null)
        }}>
          <input className="input !py-1.5" inputMode="numeric" autoFocus placeholder="leer = automatisch" value={edit}
            onChange={(e) => setEdit(e.target.value.replace(/[^\d,.]/g, ''))} />
          <span className="text-sm text-ink-soft">km</span>
          <button className="btn !px-3 !py-1.5 !text-base">OK</button>
        </form>
      ) : (
        <>
          <span className="flex-1">
            <span className="font-display text-2xl leading-none">{visit.travelKm != null ? formatKm(visit.travelKm) : '–'}</span>
            <span className="ml-2 text-xs text-ink-soft">
              {visit.travelKm == null ? (home ? 'Stadion ohne genaue Lage' : 'Heimatort im Konto setzen') : visit.travelKmManual ? 'selbst eingetragen' : 'hin & zurück, geschätzt'}
            </span>
          </span>
          <button className="btn-ghost" aria-label="Kilometer ändern" onClick={() => setEdit(visit.travelKm != null ? String(visit.travelKm) : '')}><Pencil size={15} /></button>
        </>
      )}
    </div>
  )
}

/** Eigene Fotos eines Besuchs + Hochladen. */
export function VisitPhotos({ visitId }: { visitId: string }) {
  const photos = useLiveQuery(() => db.photos.where('visitId').equals(visitId).toArray(), [visitId])
  const urls = usePhotoUrls((photos ?? []).map((p) => p.path))
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="label">Fotos</span>
        <PhotoButton visitId={visitId} label="Foto hinzufügen" />
      </div>
      {photos && photos.length > 0 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {photos.map((p) => (
            <div key={p.id} className="relative h-28 w-28 shrink-0 overflow-hidden rounded-lg bg-carton">
              {urls[p.path] && <img src={urls[p.path]} alt="" className="h-full w-full object-cover" />}
              <button aria-label="Foto löschen" onClick={() => { if (confirm('Foto löschen?')) void deletePhoto(p.id) }}
                className="absolute top-1 right-1 rounded-full bg-ink/60 p-1 text-paper"><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
