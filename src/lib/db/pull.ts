import { supabase } from '../supabase/client'
import { db, type Ground, type GroundKind, type Match } from './schema'

type RemoteMatch = {
  id: string
  kickoff: string
  home_name: string
  away_name: string
  home_goals: number | null
  away_goals: number | null
  source: 'api' | 'manual'
  competitions: { name: string } | null
  grounds: { id: string; name: string; city: string | null; kind: GroundKind } | null
}

const SELECT = 'id, kickoff, home_name, away_name, home_goals, away_goals, source, competitions(name), grounds(id, name, city, kind)'

async function store(rows: RemoteMatch[]): Promise<Match[]> {
  const grounds: Ground[] = rows.filter((r) => r.grounds).map((r) => ({
    id: r.grounds!.id, name: r.grounds!.name, city: r.grounds!.city ?? undefined, kind: r.grounds!.kind,
  }))
  // Koordinaten lokal angelegter Grounds nicht überschreiben
  for (const g of grounds) {
    const local = await db.grounds.get(g.id)
    await db.grounds.put({ ...g, lat: local?.lat, lng: local?.lng })
  }
  const matches: Match[] = rows.map((r) => ({
    id: r.id,
    kickoff: r.kickoff,
    homeName: r.home_name,
    awayName: r.away_name,
    homeGoals: r.home_goals ?? undefined,
    awayGoals: r.away_goals ?? undefined,
    groundId: r.grounds?.id,
    competition: r.competitions?.name,
    source: r.source,
  }))
  await db.matches.bulkPut(matches)
  return matches
}

/** Alle Spiele eines Kalendertags (lokale Zeit). Online aus Supabase, offline aus dem lokalen Cache. */
export async function matchesOnDay(day: string): Promise<Match[]> {
  const start = new Date(`${day}T00:00:00`)
  const end = new Date(start.getTime() + 864e5)
  if (supabase && navigator.onLine) {
    const { data, error } = await supabase.from('matches').select(SELECT)
      .gte('kickoff', start.toISOString()).lt('kickoff', end.toISOString())
      .order('kickoff').limit(500)
    if (!error && data) return store(data as unknown as RemoteMatch[])
  }
  return db.matches.where('kickoff').between(start.toISOString(), end.toISOString()).toArray()
}

/** Eigene Besuche (inkl. Spiel + Ground) auf dieses Gerät holen, z.B. nach Login auf neuem Handy. */
export async function pullVisits(): Promise<number> {
  if (!supabase || !navigator.onLine) return 0
  const { data, error } = await supabase.from('visits')
    .select(`id, notes, rating, created_at, matches(${SELECT})`).range(0, 9999)
  if (error || !data) return 0
  const rows = data as unknown as Array<{ id: string; notes: string | null; rating: number | null; created_at: string; matches: RemoteMatch }>
  await store(rows.map((r) => r.matches).filter(Boolean))
  await db.visits.bulkPut(rows.map((r) => ({
    id: r.id, matchId: r.matches.id, notes: r.notes ?? undefined, rating: r.rating ?? undefined, createdAt: r.created_at,
  })))
  return rows.length
}
