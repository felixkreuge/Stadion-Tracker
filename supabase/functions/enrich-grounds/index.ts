// Grounds anreichern: exakte Koordinaten + Foto (Wikidata / Wikimedia Commons), Fallback Koordinaten aus OpenStreetMap (Overpass).
//   POST ?limit=40   → bearbeitet bis zu `limit` Grounds ohne enriched_at
//   POST ?id=<uuid>  → genau einen Ground (erneut) anreichern
// Aufruf über `select public.invoke_import('enrich-grounds', '?limit=40')` (Geheimnis liegt im Vault).
import { createClient } from 'npm:@supabase/supabase-js@2'

const UA = 'StadionTracker/1.0 (personal groundhopping app)'
const WD = 'https://www.wikidata.org/w/api.php'
const COMMONS = 'https://commons.wikimedia.org/w/api.php'

// Wikidata-Klassen für Sportstätten (P31)
const VENUE_TYPES = new Set([
  'Q483110', // Stadion
  'Q1154710', // Fußballstadion
  'Q1076486', // Sportstätte
  'Q641226', // Arena
  'Q2207035', // Sportpark
  'Q1371849', // Leichtathletikstadion
  'Q2338524', // Sportanlage
])

type Claim = { mainsnak?: { datavalue?: { value: unknown } } }
type Entity = { id: string; labels?: Record<string, { value: string }>; claims?: Record<string, Claim[]> }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** GET mit Wiederholung bei Rate-Limit (429) / Überlastung (5xx). */
async function getJson(url: string, init?: RequestInit): Promise<any> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init?.headers } })
    if (res.ok) return res.json()
    const retryable = res.status === 429 || res.status >= 500
    if (!retryable || attempt >= 4) throw new Error(`${new URL(url).host} ${res.status}`)
    const wait = Number(res.headers.get('Retry-After')) || 4 * attempt
    await res.body?.cancel()
    await sleep(Math.min(wait, 20) * 1000)
  }
}

const claimValues = (e: Entity, p: string) => (e.claims?.[p] ?? []).map((c) => c.mainsnak?.datavalue?.value).filter(Boolean)

async function searchWikidata(term: string): Promise<string[]> {
  const q = new URLSearchParams({ action: 'wbsearchentities', search: term, language: 'de', uselang: 'de', type: 'item', limit: '7', format: 'json' })
  const data = await getJson(`${WD}?${q}`)
  return (data.search ?? []).map((s: { id: string }) => s.id)
}

async function getEntities(ids: string[]): Promise<Entity[]> {
  if (!ids.length) return []
  const q = new URLSearchParams({ action: 'wbgetentities', ids: ids.join('|'), props: 'claims|labels', languages: 'de|en', format: 'json' })
  const data = await getJson(`${WD}?${q}`)
  return ids.map((id) => data.entities?.[id]).filter(Boolean)
}

/** Distanz in km (Haversine) */
function km(a: [number, number], b: [number, number]) {
  const R = 6371, r = (d: number) => (d * Math.PI) / 180
  const dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// Ortsmittelpunkt über Wikidata (Nominatim sperrt Rechenzentrums-IPs wie die von Supabase)
const cityCache = new Map<string, [number, number] | null>()
async function cityPosition(city: string): Promise<[number, number] | null> {
  if (cityCache.has(city)) return cityCache.get(city)!
  let pos: [number, number] | null = null
  try {
    for (const e of await getEntities((await searchWikidata(city)).slice(0, 4))) {
      const c = claimValues(e, 'P625')[0] as { latitude: number; longitude: number } | undefined
      if (c) { pos = [c.latitude, c.longitude]; break }
    }
  } catch { /* ohne Ortsprüfung weiter */ }
  cityCache.set(city, pos)
  await sleep(200)
  return pos
}

/** Exakte Lage aus OpenStreetMap: Sportstätte mit passendem Namen im Umkreis von 25 km um den Ort. */
async function overpassPosition(name: string, near: [number, number]): Promise<[number, number] | null> {
  // markante Namensteile (ohne Sponsor-Füllwörter) als Suchmuster
  const words = name.split(/[\s-]+/).filter((w) => w.length > 2 && !/^(stadion|arena|park|sportpark|sportplatz|der|des|dem|an|am)$/i.test(w))
  const pattern = (words.length ? words : [name]).map((w) => w.replace(/[.*+?^${}()|[\]\\"]/g, '.')).join('|')
  const q = `[out:json][timeout:20];nwr["leisure"~"^(stadium|sports_centre|pitch)$"]["name"~"${pattern}",i](around:25000,${near[0]},${near[1]});out center 5;`
  const data = await getJson('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }) })
  const els = (data.elements ?? []) as Array<{ tags?: Record<string, string>; lat?: number; lon?: number; center?: { lat: number; lon: number } }>
  // Stadien vor Sportzentren vor einzelnen Plätzen
  const rank = (t?: Record<string, string>) => ({ stadium: 0, sports_centre: 1, pitch: 2 } as Record<string, number>)[t?.leisure ?? ''] ?? 3
  const best = els.sort((a, b) => rank(a.tags) - rank(b.tags))[0]
  const lat = best?.center?.lat ?? best?.lat, lon = best?.center?.lon ?? best?.lon
  return lat != null && lon != null ? [lat, lon] : null
}

async function commonsPhoto(file: string): Promise<{ url: string; credit: string } | null> {
  const q = new URLSearchParams({
    action: 'query', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '900', format: 'json',
  })
  const data = await getJson(`${COMMONS}?${q}`)
  const page = Object.values(data.query?.pages ?? {})[0] as any
  const info = page?.imageinfo?.[0]
  if (!info?.thumburl) return null
  const strip = (s?: string) => (s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
  const artist = strip(info.extmetadata?.Artist?.value) || 'Wikimedia Commons'
  const license = strip(info.extmetadata?.LicenseShortName?.value)
  return { url: info.thumburl, credit: `Foto: ${artist.slice(0, 80)}${license ? ` · ${license}` : ''} · Wikimedia Commons` }
}

type Ground = { id: string; name: string; city: string | null; wikidata_id: string | null; lat: number | null }

async function enrich(g: Ground) {
  // Ortsmittelpunkt als Plausibilitätsprüfung (Treffer muss < 40 km vom Ort liegen)
  const cityPos = g.city ? await cityPosition(g.city) : null

  let best: { e: Entity; pos: [number, number] } | null = null
  const terms = g.wikidata_id ? [] : [...new Set([g.name, g.city ? `${g.name} ${g.city}` : null].filter(Boolean) as string[])]
  const ids = g.wikidata_id ? [g.wikidata_id] : [...new Set((await Promise.all(terms.map(searchWikidata))).flat())]
  for (const e of await getEntities(ids)) {
    const coord = claimValues(e, 'P625')[0] as { latitude: number; longitude: number } | undefined
    if (!coord) continue
    const types = claimValues(e, 'P31').map((v: any) => v.id as string)
    // Sportstätte erkennen: bekannte Klasse ODER Zuschauerkapazität (P1083) / Heimverein (P466),
    // z. B. Olympiastadion Berlin ist nur als „Olympiastadion“ klassifiziert
    const venueLike = types.some((t) => VENUE_TYPES.has(t)) || claimValues(e, 'P1083').length > 0 || claimValues(e, 'P466').length > 0
    if (!g.wikidata_id && !venueLike) continue
    const pos: [number, number] = [coord.latitude, coord.longitude]
    if (cityPos && km(pos, cityPos) > 40) continue
    best = { e, pos }
    break
  }

  let pos = best?.pos ?? null
  let photo: { url: string; credit: string } | null = null
  if (best) {
    const file = claimValues(best.e, 'P18')[0] as string | undefined
    if (file) photo = await commonsPhoto(file).catch(() => null)
  }
  // Ohne Wikidata-Koordinaten: exakte Lage aus OpenStreetMap (keine Ortsmitte – lieber kein Pin als ein falscher)
  let source = best ? 'wikidata' : null
  if (!pos && g.lat == null && cityPos) {
    pos = await overpassPosition(g.name, cityPos).catch(() => null)
    if (pos) source = 'osm'
  }
  return { pos, photo, wikidataId: best?.e.id ?? g.wikidata_id, source }
}

Deno.serve(async (req) => {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: allowed } = await db.rpc('check_cron_secret', { token })
  if (allowed !== true) return new Response('forbidden', { status: 403 })

  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  const limit = Math.min(Number(url.searchParams.get('limit') ?? 15), 40)
  let q = db.from('grounds').select('id, name, city, wikidata_id, lat')
  q = id ? q.eq('id', id) : q.is('enriched_at', null).limit(limit)
  const { data: grounds, error } = await q
  if (error) return new Response(error.message, { status: 500 })

  const started = Date.now()
  const stats = { done: 0, coords: 0, osm: 0, photos: 0, noMatch: [] as string[], failed: 0, remaining: 0 }
  for (const g of (grounds ?? []) as Ground[]) {
    if (Date.now() - started > 110_000) break // Laufzeitgrenze der Edge Function
    try {
      if (stats.done + stats.failed > 0) await sleep(1500) // Wikidata schonen (geteilte Server-IP)
      const r = await enrich(g)
      if (r.source === 'osm') stats.osm++
      if (!r.pos && g.lat == null) stats.noMatch.push(`${g.name} (${g.city ?? '?'})`)
      const patch: Record<string, unknown> = { enriched_at: new Date().toISOString(), wikidata_id: r.wikidataId }
      // GPS-Koordinaten selbst angelegter Grounds nicht überschreiben
      if (r.pos && g.lat == null) { patch.geom = `SRID=4326;POINT(${r.pos[1]} ${r.pos[0]})`; stats.coords++ }
      if (r.photo) { patch.photo_url = r.photo.url; patch.photo_credit = r.photo.credit; stats.photos++ }
      const { error: upErr } = await db.from('grounds').update(patch).eq('id', g.id)
      if (upErr) throw upErr
      stats.done++
    } catch (e) {
      stats.failed++
      console.warn(g.name, (e as Error).message)
      // trotzdem markieren, damit ein kaputter Eintrag nicht jeden Lauf blockiert (?id=… wiederholt gezielt)
      await db.from('grounds').update({ enriched_at: new Date().toISOString() }).eq('id', g.id)
    }
  }
  const { count } = await db.from('grounds').select('id', { count: 'exact', head: true }).is('enriched_at', null)
  stats.remaining = count ?? 0
  return Response.json(stats)
})
