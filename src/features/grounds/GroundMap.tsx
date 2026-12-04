import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre 6 sucht seinen Worker neben dem eigenen Modul – im Vite-Build liegt er dort nicht.
// Daher die Worker-Datei ausdrücklich als Asset einbinden (ohne Worker: keine Kacheln, keine Pins).
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef } from 'react'
import type * as GeoJSON from 'geojson'
import type { Ground } from '../../lib/db/schema'

export type MapGround = Ground & { visited: boolean; visits?: number }

maplibregl.setWorkerUrl(workerUrl)

const STYLE = 'https://tiles.openfreemap.org/styles/positron'
const STAMP = '#c0392b'
const FAINT = '#9a8f7d'

function toGeoJSON(grounds: MapGround[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: grounds
      .filter((g) => g.lat != null && g.lng != null)
      .map((g) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [g.lng!, g.lat!] },
        properties: { id: g.id, name: g.name, city: g.city ?? '', visited: g.visited ? 1 : 0, visits: g.visits ?? 0, photo: g.photoUrl ?? '' },
      })),
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/**
 * Karte mit Stempel-Pins. Besuchte Grounds rot, unbesuchte grau; nahe Pins werden zu Zählern zusammengefasst.
 * `home` zeichnet optional Linien von zu Hause zu jedem besuchten Ground.
 */
export function GroundMap({ grounds, onOpen, home, className = 'h-[60dvh]', fit = true }: {
  grounds: MapGround[]
  onOpen?: (id: string) => void
  home?: { lat: number; lng: number } | null
  className?: string
  fit?: boolean
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const ready = useRef<Promise<void> | null>(null)
  const openRef = useRef(onOpen)
  useEffect(() => { openRef.current = onOpen }, [onOpen])

  useEffect(() => {
    if (!el.current) return
    const m = new maplibregl.Map({ container: el.current, style: STYLE, center: [10.4, 51.1], zoom: 4.6, attributionControl: { compact: true } })
    map.current = m
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    ready.current = new Promise((resolve) => m.on('load', () => {
      m.addSource('grounds', { type: 'geojson', data: toGeoJSON([]), cluster: true, clusterRadius: 38, clusterMaxZoom: 11,
        clusterProperties: { visited: ['+', ['get', 'visited']] } })
      m.addSource('routes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({ id: 'routes', type: 'line', source: 'routes', paint: { 'line-color': STAMP, 'line-width': 1.4, 'line-opacity': 0.45, 'line-dasharray': [2, 2] } })
      m.addLayer({ id: 'clusters', type: 'circle', source: 'grounds', filter: ['has', 'point_count'],
        paint: {
          'circle-color': ['case', ['>', ['get', 'visited'], 0], STAMP, FAINT],
          'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 30, 24],
          'circle-stroke-width': 3, 'circle-stroke-color': '#fbf6ea',
        } })
      m.addLayer({ id: 'cluster-count', type: 'symbol', source: 'grounds', filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 13, 'text-font': ['Noto Sans Bold'] },
        paint: { 'text-color': '#fbf6ea' } })
      m.addLayer({ id: 'pins', type: 'circle', source: 'grounds', filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['case', ['==', ['get', 'visited'], 1], STAMP, '#fbf6ea'],
          'circle-radius': ['case', ['==', ['get', 'visited'], 1], 8, 5],
          'circle-stroke-width': ['case', ['==', ['get', 'visited'], 1], 3, 2],
          'circle-stroke-color': ['case', ['==', ['get', 'visited'], 1], '#fbf6ea', FAINT],
        } })
      m.addLayer({ id: 'home', type: 'circle', source: 'routes', filter: ['==', ['geometry-type'], 'Point'],
        paint: { 'circle-color': '#2f6b3a', 'circle-radius': 8, 'circle-stroke-width': 3, 'circle-stroke-color': '#fbf6ea' } })

      m.on('click', 'clusters', async (e) => {
        const f = e.features?.[0]
        if (!f) return
        const src = m.getSource('grounds') as maplibregl.GeoJSONSource
        const zoom = await src.getClusterExpansionZoom(f.properties.cluster_id)
        m.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom })
      })
      m.on('click', 'pins', (e) => {
        const f = e.features?.[0]
        if (!f) return
        const p = f.properties as { id: string; name: string; city: string; visited: number; visits: number; photo: string }
        const html = `<div class="w-48 font-sans">
          ${p.photo ? `<img src="${esc(p.photo)}" class="mb-1.5 h-24 w-full rounded object-cover [filter:sepia(.28)]" alt="">` : ''}
          <div class="font-display text-xl leading-none">${esc(p.name)}</div>
          <div class="text-xs text-ink-soft">${esc(p.city)}${p.visited ? ` · ${p.visits}× besucht` : ' · noch nicht besucht'}</div>
          ${p.visited ? `<button data-open="${esc(p.id)}" class="mt-1.5 text-sm font-semibold text-stamp">Details →</button>` : ''}
        </div>`
        const popup = new maplibregl.Popup({ offset: 12, maxWidth: '220px' })
          .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number]).setHTML(html).addTo(m)
        popup.getElement().querySelector('[data-open]')?.addEventListener('click', () => openRef.current?.(p.id))
      })
      for (const l of ['clusters', 'pins']) {
        m.on('mouseenter', l, () => { m.getCanvas().style.cursor = 'pointer' })
        m.on('mouseleave', l, () => { m.getCanvas().style.cursor = '' })
      }
      resolve()
    }))
    return () => m.remove()
  }, [])

  useEffect(() => {
    void ready.current?.then(() => {
      const m = map.current
      if (!m) return
      const data = toGeoJSON(grounds)
      ;(m.getSource('grounds') as maplibregl.GeoJSONSource).setData(data)
      const visited = data.features.filter((f) => f.properties!.visited === 1)
      ;(m.getSource('routes') as maplibregl.GeoJSONSource).setData({
        type: 'FeatureCollection',
        features: home ? [
          { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [home.lng, home.lat] } },
          ...visited.map((f) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: [[home.lng, home.lat], f.geometry.coordinates] } })),
        ] : [],
      })
      const focus = visited.length ? visited : data.features
      if (fit && focus.length) {
        const b = new maplibregl.LngLatBounds()
        focus.forEach((f) => b.extend(f.geometry.coordinates as [number, number]))
        if (home && visited.length) b.extend([home.lng, home.lat])
        m.fitBounds(b, { padding: 48, maxZoom: 13, duration: 0 })
      }
    })
  }, [grounds, home, fit])

  return <div ref={el} className={`relative w-full overflow-hidden rounded-2xl bg-carton shadow-ticket ${className}`} />
}
