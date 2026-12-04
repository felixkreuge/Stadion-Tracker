// Nächtlicher Spiel-Import von API-Football in `matches`.
//   POST                      → Spiele der letzten 7 und nächsten 14 Tage für alle aktiven sync_competitions
//   POST ?from=…&to=…         → beliebiger Zeitraum (Backfill), max. eine Saison pro Aufruf
//   GET  ?discover=1          → listet deutsche Ligen inkl. IDs (zum Nachtragen der Regionalligen)
// Secret: API_FOOTBALL_KEY. Aufruf über `select public.invoke_import('<name>', '?param=…')` (Geheimnis liegt im Vault).
import { createClient } from 'npm:@supabase/supabase-js@2'

const API = 'https://v3.football.api-sports.io'

type ApiFixture = {
  fixture: { id: number; date: string; status: { short: string }; venue: { id: number | null; name: string | null; city: string | null } }
  league: { id: number; name: string; country: string; season: number }
  teams: { home: { id: number; name: string; logo: string }; away: { id: number; name: string; logo: string } }
  goals: { home: number | null; away: number | null }
}

async function api<T>(path: string, params: Record<string, string | number>): Promise<T[]> {
  const url = new URL(API + path)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)))
  const res = await fetch(url, { headers: { 'x-apisports-key': Deno.env.get('API_FOOTBALL_KEY')! } })
  const body = await res.json()
  const errors = body.errors && Object.keys(body.errors).length ? JSON.stringify(body.errors) : null
  if (!res.ok || errors) throw new Error(`API-Football ${path}: ${errors ?? res.status}`)
  return body.response as T[]
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Free-Tarif: max. 10 Abfragen/Minute → Pause zwischen den Ligen. */
const PAUSE_MS = Number(Deno.env.get('API_FOOTBALL_PAUSE_MS') ?? 6500)

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
/** Saison-Startjahr (Juli–Juni), wie API-Football es erwartet. */
const seasonFor = (d: Date) => (d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1)

Deno.serve(async (req) => {
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey)
  const { data: allowed } = await admin.rpc('check_cron_secret', { token })
  if (allowed !== true) return new Response('forbidden', { status: 403 })
  const url = new URL(req.url)

  try {
    if (url.searchParams.get('discover')) {
      const leagues = await api<{ league: { id: number; name: string; type: string } }>('/leagues', { country: 'Germany', current: 'true' })
      return Response.json(leagues.map((l) => l.league))
    }

    const now = new Date()
    const from = url.searchParams.get('from') ?? isoDate(new Date(now.getTime() - 7 * 864e5))
    const to = url.searchParams.get('to') ?? isoDate(new Date(now.getTime() + 14 * 864e5))
    const season = seasonFor(new Date(from))

    const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey)
    const { data: comps, error: compErr } = await db.from('sync_competitions').select('*').eq('enabled', true)
    if (compErr) throw compErr

    const summary: Record<string, number | string> = {}
    for (const [i, c] of (comps ?? []).entries()) {
      if (i > 0) await sleep(PAUSE_MS)
      let fixtures: ApiFixture[]
      try {
        fixtures = await api<ApiFixture>('/fixtures', { league: c.api_league_id, season, from, to })
      } catch (e) {
        summary[c.name] = (e as Error).message // z.B. Saison im Free-Tarif nicht freigeschaltet
        continue
      }
      if (fixtures.length === 0) { summary[c.name] = 0; continue }

      // Wettbewerb
      const { data: comp } = await db.from('competitions')
        .upsert({ api_id: c.api_league_id, name: c.name, country: 'DE', level: c.level, kind: c.kind, season }, { onConflict: 'api_id' })
        .select('id').single()

      // Vereine
      const teams = new Map<number, { api_id: number; name: string; logo_url: string }>()
      fixtures.forEach((f) => [f.teams.home, f.teams.away].forEach((t) => teams.set(t.id, { api_id: t.id, name: t.name, logo_url: t.logo })))
      const { data: clubRows } = await db.from('clubs').upsert([...teams.values()], { onConflict: 'api_id' }).select('id, api_id')
      const clubId = new Map((clubRows ?? []).map((r) => [r.api_id as number, r.id as string]))

      // Spielstätten (ohne Koordinaten – Verknüpfung mit OSM-Grounds folgt per Name/Ort)
      const venues = new Map<number, { api_venue_id: number; name: string; city: string | null; kind: string }>()
      fixtures.forEach((f) => {
        const v = f.fixture.venue
        if (v.id && v.name) venues.set(v.id, { api_venue_id: v.id, name: v.name, city: v.city, kind: 'stadium' })
      })
      const { data: groundRows } = venues.size
        ? await db.from('grounds').upsert([...venues.values()], { onConflict: 'api_venue_id', ignoreDuplicates: false }).select('id, api_venue_id')
        : { data: [] }
      const groundId = new Map((groundRows ?? []).map((r) => [r.api_venue_id as number, r.id as string]))

      const rows = fixtures.map((f) => ({
        api_id: f.fixture.id,
        kickoff: f.fixture.date,
        home_name: f.teams.home.name,
        away_name: f.teams.away.name,
        home_club_id: clubId.get(f.teams.home.id) ?? null,
        away_club_id: clubId.get(f.teams.away.id) ?? null,
        home_goals: f.goals.home,
        away_goals: f.goals.away,
        ground_id: f.fixture.venue.id ? groundId.get(f.fixture.venue.id) ?? null : null,
        competition_id: comp?.id ?? null,
        source: 'api',
      }))
      const { error } = await db.from('matches').upsert(rows, { onConflict: 'api_id' })
      if (error) throw error
      summary[c.name] = rows.length
    }

    return Response.json({ from, to, season, summary })
  } catch (e) {
    return new Response((e as Error).message, { status: 500 })
  }
})
