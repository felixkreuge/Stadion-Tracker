// Nächtlicher Import der laufenden Saison aus OpenLigaDB (kostenlos, community-gepflegt).
//   POST            → aktuelle Saison für alle sync_competitions mit openligadb_shortcut
//   POST ?season=…  → bestimmte Saison (Startjahr, z.B. 2010 für 2010/11), Kürzel aus oldb_seasons
// Aufruf über `select public.invoke_import('<name>', '?param=…')` (Geheimnis liegt im Vault).
import { createClient } from 'npm:@supabase/supabase-js@2'

const API = 'https://api.openligadb.de'

type OldbTeam = { teamId: number; teamName: string; teamIconUrl: string | null }
type OldbMatch = {
  matchID: number
  matchDateTimeUTC: string
  matchIsFinished: boolean
  team1: OldbTeam
  team2: OldbTeam
  location: { locationID: number; locationCity: string | null; locationStadium: string | null } | null
  matchResults: { resultTypeID: number; pointsTeam1: number; pointsTeam2: number }[]
  numberOfViewers: number | null
}

/** Vereinsnamen vergleichbar machen: "1. FC Köln" ≈ "FC Koeln" ≈ "Koln", "FC Schalke 04" ≈ "Schalke 04". */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD').replace(/\p{Diacritic}/gu, '') // Köln → koln
    .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u') // Koeln → koln
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !/^\d+$/.test(t) && !['fc', 'sv', 'sc', 'tsg', 'vfl', 'vfb', 'bv', 'fsv', 'tsv', 'ev', 'e', 'v', 'de'].includes(t))
    .join(' ')
}

const seasonFor = (d: Date) => (d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1)
const finalScore = (m: OldbMatch) => m.matchResults.find((r) => r.resultTypeID === 2) ?? null

Deno.serve(async (req) => {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: allowed } = await admin.rpc('check_cron_secret', { token })
  if (allowed !== true) return new Response('forbidden', { status: 403 })
  const url = new URL(req.url)
  const season = Number(url.searchParams.get('season') ?? seasonFor(new Date()))

  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    // Kürzel je Saison aus oldb_seasons (historisch geprüft); sonst Standard-Kürzel der aktuellen Saison
    const { data: allComps, error: compErr } = await db.from('sync_competitions').select('*').eq('enabled', true)
    if (compErr) throw compErr
    const { data: seasonRows, error: seasonErr } = await db.from('oldb_seasons').select('api_league_id, shortcut').eq('season', season)
    if (seasonErr) throw seasonErr
    const bySeason = new Map((seasonRows ?? []).map((r) => [r.api_league_id as number, r.shortcut as string]))
    const comps = (allComps ?? [])
      .map((c) => ({ ...c, openligadb_shortcut: bySeason.get(c.api_league_id) ?? (season === seasonFor(new Date()) ? c.openligadb_shortcut : null) }))
      .filter((c) => c.openligadb_shortcut)

    // Heim-Grounds bekannter Vereine (aus API-Football-Daten) für den Stadion-Fallback
    const { data: homes, error: homeErr } = await db.from('club_home_grounds').select('home_name, ground_id').range(0, 9999)
    if (homeErr) throw homeErr
    const homeByKey = new Map<string, string>()
    for (const h of homes ?? []) homeByKey.set(nameKey(h.home_name), h.ground_id)
    const homeGroundFor = (team: string): string | null => {
      const k = nameKey(team)
      if (homeByKey.has(k)) return homeByKey.get(k)!
      // Teiltreffer nur, wenn der kürzere Name aus ≥2 Wörtern besteht ("koln" darf nicht "fortuna koln" treffen)
      // und beide gleiche Mannschaftsebene sind (Zweitvertretungen spielen oft woanders)
      const reserve = (x: string) => /\b(ii|u23|u21|u19)\b/.test(x)
      const words = (x: string) => x.split(' ').length
      const candidates = [...homeByKey.keys()].filter((h) =>
        reserve(h) === reserve(k) &&
        ((h.includes(k) && words(k) >= 2) || (k.includes(h) && words(h) >= 2)))
      return candidates.length === 1 ? homeByKey.get(candidates[0])! : null
    }

    const summary: Record<string, string | number> = {}
    for (const c of comps) {
      const res = await fetch(`${API}/getmatchdata/${c.openligadb_shortcut}/${season}`)
      if (!res.ok) { summary[c.name] = `OpenLigaDB ${res.status}`; continue }
      // Spiele ohne Teamnamen (z. B. noch offene Pokal-Paarungen) überspringen
      const matches = ((await res.json()) as OldbMatch[]).filter((m) => m.team1?.teamName?.trim() && m.team2?.teamName?.trim())
      if (matches.length === 0) { summary[c.name] = 0; continue }

      const { data: comp } = await db.from('competitions')
        .upsert({ api_id: c.api_league_id, name: c.name, country: 'DE', level: c.level, kind: c.kind, season }, { onConflict: 'api_id' })
        .select('id').single()

      // Vereine
      const teams = new Map<number, { oldb_id: number; name: string; logo_url: string | null }>()
      matches.forEach((m) => [m.team1, m.team2].forEach((t) => teams.set(t.teamId, { oldb_id: t.teamId, name: t.teamName, logo_url: t.teamIconUrl })))
      const { data: clubRows, error: clubErr } = await db.from('clubs').upsert([...teams.values()], { onConflict: 'oldb_id' }).select('id, oldb_id')
      if (clubErr) throw clubErr
      const clubId = new Map((clubRows ?? []).map((r) => [r.oldb_id as number, r.id as string]))

      // Stadien, die OpenLigaDB selbst kennt (nur wenn kein bekannter Heim-Ground existiert)
      const locations = new Map<number, { oldb_location_id: number; name: string; city: string | null; kind: string }>()
      matches.forEach((m) => {
        const l = m.location
        if (l?.locationStadium && !homeGroundFor(m.team1.teamName)) {
          locations.set(l.locationID, { oldb_location_id: l.locationID, name: l.locationStadium.trim(), city: l.locationCity?.trim() || null, kind: 'stadium' })
        }
      })
      const { data: locRows, error: locErr } = locations.size
        ? await db.from('grounds').upsert([...locations.values()], { onConflict: 'oldb_location_id' }).select('id, oldb_location_id')
        : { data: [], error: null }
      if (locErr) throw locErr
      const locGround = new Map((locRows ?? []).map((r) => [r.oldb_location_id as number, r.id as string]))

      let withGround = 0
      const rows = matches.map((m) => {
        const score = finalScore(m)
        const inferred = homeGroundFor(m.team1.teamName)
        const sourced = m.location ? locGround.get(m.location.locationID) ?? null : null
        // Bei alten Saisons ist das heutige Heimstadion nur eine Vermutung → markieren
        const ground = inferred ?? sourced
        if (ground) withGround++
        return {
          oldb_id: m.matchID,
          kickoff: m.matchDateTimeUTC,
          home_name: m.team1.teamName,
          away_name: m.team2.teamName,
          home_club_id: clubId.get(m.team1.teamId) ?? null,
          away_club_id: clubId.get(m.team2.teamId) ?? null,
          home_goals: m.matchIsFinished && score ? score.pointsTeam1 : null,
          away_goals: m.matchIsFinished && score ? score.pointsTeam2 : null,
          ground_id: ground,
          ground_inferred: ground !== null && ground === inferred && season < seasonFor(new Date()),
          competition_id: comp?.id ?? null,
          source: 'api',
        }
      })
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await db.from('matches').upsert(rows.slice(i, i + 500), { onConflict: 'oldb_id' })
        if (error) throw error
      }
      summary[c.name] = `${rows.length} Spiele, ${withGround} mit Ground`
    }

    return Response.json({ season, summary })
  } catch (e) {
    return new Response((e as Error).message, { status: 500 })
  }
})
