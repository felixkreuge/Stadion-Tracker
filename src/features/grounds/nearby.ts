import { db, type Ground } from '../../lib/db/schema'
import { distanceM } from '../../lib/geo'
import { supabase } from '../../lib/supabase/client'

export type NearbyGround = Ground & { distanceM: number }

/**
 * Grounds im Umkreis: online über PostGIS (inkl. OSM-Import), offline aus dem lokalen Cache.
 * Online-Treffer werden lokal gespeichert, damit sie beim nächsten Funkloch verfügbar sind.
 */
export async function findNearbyGrounds(lat: number, lng: number, radiusM = 5000): Promise<NearbyGround[]> {
  if (supabase && navigator.onLine) {
    const { data, error } = await supabase.rpc('grounds_nearby', { lat, lng, radius_m: radiusM })
    if (!error && data) {
      const rows = (data as Array<Ground & { distance_m: number }>).map((r) => ({
        id: r.id, name: r.name, city: r.city ?? undefined, kind: r.kind, lat: r.lat, lng: r.lng,
        distanceM: r.distance_m,
      }))
      await db.grounds.bulkPut(rows.map(({ distanceM: _d, ...g }) => g))
      return rows
    }
  }
  const all = await db.grounds.toArray()
  return all
    .filter((g) => g.lat != null && g.lng != null)
    .map((g) => ({ ...g, distanceM: distanceM(lat, lng, g.lat!, g.lng!) }))
    .filter((g) => g.distanceM <= radiusM)
    .sort((a, b) => a.distanceM - b.distanceM)
}
