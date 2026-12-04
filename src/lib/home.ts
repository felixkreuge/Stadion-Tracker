import { useLiveQuery } from 'dexie-react-hooks'
import { db, visitGroundId } from './db/schema'
import { enqueue, flushOutbox } from './db/sync'
import { distanceM } from './geo'
import { supabase } from './supabase/client'

export interface Home { lat: number; lng: number; label: string }

/** Straßen-Schätzung: Luftlinie × 1,25, hin und zurück. */
export const ROAD_FACTOR = 1.25
export const travelKmBetween = (home: Home, lat: number, lng: number) =>
  Math.round((distanceM(home.lat, home.lng, lat, lng) / 1000) * ROAD_FACTOR * 2)

export function useHome(): Home | null | undefined {
  return useLiveQuery(async () => ((await db.settings.get('home'))?.value as Home | undefined) ?? null, [])
}

export async function getHome(): Promise<Home | null> {
  return ((await db.settings.get('home'))?.value as Home | undefined) ?? null
}

export async function setHome(home: Home) {
  await db.settings.put({ key: 'home', value: home })
  if (supabase) {
    const { data } = await supabase.auth.getUser()
    if (data.user) {
      await supabase.from('profiles').update({ home_lat: home.lat, home_lng: home.lng, home_label: home.label }).eq('user_id', data.user.id)
    }
  }
  // Beim ersten Setzen alle bisherigen Besuche nachberechnen (manuelle Korrekturen bleiben)
  await fillTravelKm(true)
}

/**
 * Trägt fehlende Reisekilometer nach (z. B. weil das Stadion damals noch keine Koordinaten hatte).
 * `recompute` = auch bereits berechnete (nicht manuelle) Werte neu berechnen.
 */
export async function fillTravelKm(recompute = false): Promise<number> {
  const home = await getHome()
  if (!home) return 0
  const visits = (await db.visits.toArray()).filter((v) => !v.travelKmManual && (recompute || v.travelKm == null))
  const matches = await db.matches.bulkGet(visits.map((v) => v.matchId))
  let changed = 0
  for (const [i, v] of visits.entries()) {
    const gid = visitGroundId(v, matches[i] ?? undefined)
    const g = gid ? await db.grounds.get(gid) : undefined
    if (g?.lat == null || g.lng == null) continue
    const km = travelKmBetween(home, g.lat, g.lng)
    if (km === v.travelKm) continue
    await db.visits.update(v.id, { travelKm: km })
    await enqueue('visits', v.id)
    changed++
  }
  if (changed) void flushOutbox()
  return changed
}

export async function setManualTravelKm(visitId: string, km: number | null) {
  await db.visits.update(visitId, km == null ? { travelKm: undefined, travelKmManual: false } : { travelKm: km, travelKmManual: true })
  if (km == null) await fillTravelKm()
  await enqueue('visits', visitId)
  void flushOutbox()
}

/** Adresse → Koordinaten (OpenStreetMap Nominatim, direkt aus dem Browser). */
export async function geocode(q: string): Promise<{ lat: number; lng: number; label: string }[]> {
  const p = new URLSearchParams({ q, format: 'json', limit: '5', countrycodes: 'de,at,ch,nl,be,lu,fr,pl,cz,dk', 'accept-language': 'de' })
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${p}`)
  if (!res.ok) return []
  const data = (await res.json()) as { lat: string; lon: string; display_name: string }[]
  return data.map((d) => ({ lat: Number(d.lat), lng: Number(d.lon), label: d.display_name.split(',').slice(0, 2).join(',').trim() }))
}

export const formatKm = (km: number) => `${Math.round(km).toLocaleString('de-DE')} km`
