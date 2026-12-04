import { supabase } from '../supabase/client'
import { db, type Ground, type GroundKind, type Match } from './schema'

type RemoteClub = { name: string; logo_url: string | null } | null
type RemoteMatch = {
  id: string
  kickoff: string
  home_name: string
  away_name: string
  home_goals: number | null
  away_goals: number | null
  ground_inferred: boolean | null
  source: 'api' | 'manual'
  competitions: { name: string } | null
  grounds: { id: string; name: string; city: string | null; kind: GroundKind } | null
  home: RemoteClub
  away: RemoteClub
}

const SELECT =
  'id, kickoff, home_name, away_name, home_goals, away_goals, ground_inferred, source, ' +
  'competitions(name), grounds(id, name, city, kind), ' +
  'home:clubs!matches_home_club_id_fkey(name, logo_url), away:clubs!matches_away_club_id_fkey(name, logo_url)'

async function storeGrounds(grounds: Ground[]) {
  for (const g of grounds) {
    const local = await db.grounds.get(g.id)
    // Koordinaten lokal angelegter Grounds nicht überschreiben
    await db.grounds.put({ ...g, lat: local?.lat ?? g.lat, lng: local?.lng ?? g.lng })
  }
}

async function store(rows: RemoteMatch[]): Promise<Match[]> {
  await storeGrounds(rows.filter((r) => r.grounds).map((r) => ({
    id: r.grounds!.id, name: r.grounds!.name, city: r.grounds!.city ?? undefined, kind: r.grounds!.kind,
  })))
  const matches: Match[] = rows.map((r) => ({
    id: r.id,
    kickoff: r.kickoff,
    homeName: r.home_name,
    awayName: r.away_name,
    homeLogo: r.home?.logo_url ?? undefined,
    awayLogo: r.away?.logo_url ?? undefined,
    homeGoals: r.home_goals ?? undefined,
    awayGoals: r.away_goals ?? undefined,
    groundId: r.grounds?.id,
    groundInferred: r.ground_inferred ?? false,
    competition: r.competitions?.name,
    source: r.source,
  }))
  await db.matches.bulkPut(matches)
  return matches
}

export interface MatchQuery {
  from: Date
  to: Date
  /** Nur Spiele mit einem dieser Vereine */
  clubs?: string[]
  /** Freitext-Vereinssuche (≥ 3 Zeichen) */
  search?: string
}

const PAGE = 1000
const MAX = 5000

/** Spiele in einem Zeitraum (optional nach Vereinen/Suche gefiltert). Online aus Supabase, offline aus dem Cache. */
export async function matchesInRange(q: MatchQuery): Promise<{ matches: Match[]; truncated: boolean; offline: boolean }> {
  const search = q.search?.trim()
  if (supabase && navigator.onLine) {
    const out: RemoteMatch[] = []
    let truncated = false
    for (let offset = 0; offset < MAX; offset += PAGE) {
      let req = supabase.from('matches').select(SELECT)
        .gte('kickoff', q.from.toISOString()).lt('kickoff', q.to.toISOString())
      if (q.clubs?.length) {
        const list = q.clubs.map((c) => `"${c.replace(/"/g, '')}"`).join(',')
        req = req.or(`home_name.in.(${list}),away_name.in.(${list})`)
      }
      if (search && search.length >= 3) {
        const s = search.replace(/[%,()]/g, ' ')
        req = req.or(`home_name.ilike.%${s}%,away_name.ilike.%${s}%`)
      }
      const { data, error } = await req.order('kickoff', { ascending: false }).range(offset, offset + PAGE - 1)
      if (error || !data) break
      out.push(...(data as unknown as RemoteMatch[]))
      if (data.length < PAGE) break
      if (offset + PAGE >= MAX) truncated = true
    }
    if (out.length || navigator.onLine) return { matches: await store(out), truncated, offline: false }
  }

  // Offline: lokaler Cache
  let local = await db.matches.where('kickoff').between(q.from.toISOString(), q.to.toISOString()).toArray()
  if (q.clubs?.length) local = local.filter((m) => q.clubs!.includes(m.homeName) || q.clubs!.includes(m.awayName))
  if (search && search.length >= 3) {
    const s = search.toLowerCase()
    local = local.filter((m) => m.homeName.toLowerCase().includes(s) || m.awayName.toLowerCase().includes(s))
  }
  return { matches: local.sort((a, b) => b.kickoff.localeCompare(a.kickoff)), truncated: false, offline: true }
}

/** Vereinsnamen für Autovervollständigung (Favoriten hinzufügen). */
export async function searchClubs(term: string): Promise<string[]> {
  const t = term.trim()
  if (t.length < 2) return []
  if (supabase && navigator.onLine) {
    const { data } = await supabase.from('clubs').select('name').ilike('name', `%${t.replace(/[%,]/g, ' ')}%`).limit(30)
    return [...new Set((data ?? []).map((r) => r.name as string))].sort()
  }
  const ms = await db.matches.toArray()
  const s = t.toLowerCase()
  return [...new Set(ms.flatMap((m) => [m.homeName, m.awayName]).filter((n) => n.toLowerCase().includes(s)))].sort()
}

/** Stadionsuche (für „Stadion ändern“). */
export async function searchGrounds(term: string): Promise<Ground[]> {
  const t = term.trim()
  if (t.length < 2) return []
  if (supabase && navigator.onLine) {
    const s = t.replace(/[%,()]/g, ' ')
    const { data } = await supabase.from('grounds').select('id, name, city, kind')
      .or(`name.ilike.%${s}%,city.ilike.%${s}%`).limit(25)
    const grounds = (data ?? []).map((g) => ({ id: g.id, name: g.name, city: g.city ?? undefined, kind: g.kind as GroundKind }))
    await storeGrounds(grounds)
    return grounds
  }
  const s = t.toLowerCase()
  return (await db.grounds.toArray()).filter((g) => g.name.toLowerCase().includes(s) || g.city?.toLowerCase().includes(s)).slice(0, 25)
}

/** Eigene Besuche + Favoriten auf dieses Gerät holen (nach Login / auf neuem Handy). */
export async function pullUserData(): Promise<number> {
  if (!supabase || !navigator.onLine) return 0
  const { data, error } = await supabase.from('visits')
    .select(`id, notes, rating, created_at, ground_id, matches(${SELECT})`).range(0, 9999)
  if (error || !data) return 0
  const rows = data as unknown as Array<{ id: string; notes: string | null; rating: number | null; created_at: string; ground_id: string | null; matches: RemoteMatch }>
  await store(rows.map((r) => r.matches).filter(Boolean))
  const overrideIds = rows.map((r) => r.ground_id).filter((x): x is string => !!x)
  if (overrideIds.length) {
    const { data: gs } = await supabase.from('grounds').select('id, name, city, kind').in('id', overrideIds)
    await storeGrounds((gs ?? []).map((g) => ({ id: g.id, name: g.name, city: g.city ?? undefined, kind: g.kind as GroundKind })))
  }
  await db.visits.bulkPut(rows.map((r) => ({
    id: r.id, matchId: r.matches.id, groundId: r.ground_id ?? undefined,
    notes: r.notes ?? undefined, rating: r.rating ?? undefined, createdAt: r.created_at,
  })))

  const { data: favs } = await supabase.from('favorite_clubs').select('club_name, created_at')
  if (favs) await db.favorites.bulkPut(favs.map((f) => ({ clubName: f.club_name, createdAt: f.created_at })))
  return rows.length
}
