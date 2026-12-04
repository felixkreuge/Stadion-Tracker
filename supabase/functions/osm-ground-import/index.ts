// Importiert Fußballplätze und Stadien aus OpenStreetMap (Overpass API) für eine Bounding Box.
// Aufruf: POST { "bbox": [south, west, north, east] }  – Aufruf über `select public.invoke_import('osm-ground-import')`.
// Daten © OpenStreetMap-Mitwirkende, ODbL – Attribution in der App anzeigen.
import { createClient } from 'npm:@supabase/supabase-js@2'

const OVERPASS = 'https://overpass-api.de/api/interpreter'

type OsmElement = {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

Deno.serve(async (req) => {
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: allowed } = await admin.rpc('check_cron_secret', { token })
  if (allowed !== true) return new Response('forbidden', { status: 403 })

  const { bbox } = (await req.json()) as { bbox: [number, number, number, number] }
  if (!Array.isArray(bbox) || bbox.length !== 4) return new Response('bbox fehlt', { status: 400 })
  const b = bbox.join(',')

  const query = `
    [out:json][timeout:90];
    (
      nwr["leisure"="stadium"](${b});
      nwr["leisure"="pitch"]["sport"~"soccer"](${b});
    );
    out center tags;`

  const res = await fetch(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: query }) })
  if (!res.ok) return new Response(`Overpass ${res.status}`, { status: 502 })
  const { elements } = (await res.json()) as { elements: OsmElement[] }

  const rows = elements
    .map((e) => {
      const lat = e.lat ?? e.center?.lat
      const lon = e.lon ?? e.center?.lon
      const t = e.tags ?? {}
      if (lat == null || lon == null) return null
      const isStadium = t.leisure === 'stadium'
      // Unbenannte Trainingsplätze überspringen – die würden die Nähe-Suche fluten
      if (!t.name && !isStadium) return null
      return {
        osm_id: `${e.type}/${e.id}`,
        name: t.name ?? 'Stadion (ohne Namen)',
        city: t['addr:city'] ?? null,
        country: t['addr:country'] ?? null,
        capacity: t.capacity ? Number.parseInt(t.capacity, 10) || null : null,
        kind: isStadium ? 'stadium' : t.surface === 'artificial_turf' ? 'artificial' : 'pitch',
        geom: `SRID=4326;POINT(${lon} ${lat})`,
      }
    })
    .filter((r) => r !== null)

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey)
  let imported = 0
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500)
    const { error } = await supabase.from('grounds').upsert(chunk, { onConflict: 'osm_id' })
    if (error) return new Response(error.message, { status: 500 })
    imported += chunk.length
  }

  return Response.json({ found: elements.length, imported })
})
