import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, newId } from './db/schema'
import { flushOutbox } from './db/sync'
import { supabase } from './supabase/client'

const BUCKET = 'photos'
const MAX_EDGE = 1600

/** Bild im Browser verkleinern (lange Kante 1600 px) und als WebP kodieren – spart Speicher und Datenvolumen. */
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht verarbeitet werden'))), 'image/webp', 0.82),
  )
}

/** Foto zu einem Besuch hochladen (nur online + angemeldet). */
export async function uploadVisitPhoto(visitId: string, file: File): Promise<string | null> {
  if (!supabase || !navigator.onLine) return 'Fotos lassen sich nur online hochladen.'
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return 'Zum Hochladen bitte anmelden.'
  // Der Besuch muss auf dem Server existieren, bevor das Foto daran hängt
  await flushOutbox()
  const id = newId()
  const path = `${auth.user.id}/${visitId}/${id}.webp`
  try {
    const blob = await compress(file)
    const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/webp' })
    if (up.error) return up.error.message
    const row = await supabase.from('visit_photos').insert({ id, visit_id: visitId, path, kind: 'ground' })
    if (row.error) return row.error.message
    await db.photos.put({ id, visitId, path, createdAt: new Date().toISOString() })
    return null
  } catch (e) {
    return e instanceof Error ? e.message : 'Upload fehlgeschlagen'
  }
}

export async function deletePhoto(id: string) {
  const p = await db.photos.get(id)
  if (!p) return
  await db.photos.delete(id)
  if (supabase) {
    await supabase.storage.from(BUCKET).remove([p.path])
    await supabase.from('visit_photos').delete().eq('id', id)
  }
}

// Signierte URLs (Bucket ist privat) – 1 h gültig, im Speicher zwischengespeichert
const urlCache = new Map<string, { url: string; until: number }>()
async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  const missing = paths.filter((p) => {
    const c = urlCache.get(p)
    if (c && c.until > Date.now()) { out[p] = c.url; return false }
    return true
  })
  if (missing.length && supabase && navigator.onLine) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(missing, 3600)
    for (const d of data ?? []) {
      if (d.signedUrl && d.path) {
        urlCache.set(d.path, { url: d.signedUrl, until: Date.now() + 3_500_000 })
        out[d.path] = d.signedUrl
      }
    }
  }
  return out
}

export function usePhotoUrls(paths: string[]): Record<string, string> {
  const key = paths.join('|')
  const [urls, setUrls] = useState<{ key: string; urls: Record<string, string> }>({ key: '', urls: {} })
  useEffect(() => {
    let active = true
    if (key) void signedUrls(key.split('|')).then((u) => active && setUrls({ key, urls: u }))
    return () => { active = false }
  }, [key])
  return urls.key === key ? urls.urls : {}
}

/** Eigene Fotos je Ground (über die Besuche dort). */
export function useGroundPhotos(): Map<string, string[]> | undefined {
  return useLiveQuery(async () => {
    const [photos, visits] = await Promise.all([db.photos.toArray(), db.visits.toArray()])
    const vById = new Map(visits.map((v) => [v.id, v]))
    const matches = await db.matches.bulkGet(visits.map((v) => v.matchId))
    const mById = new Map(matches.filter((m) => !!m).map((m) => [m!.id, m!]))
    const out = new Map<string, string[]>()
    for (const p of photos.sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      const v = vById.get(p.visitId)
      const gid = v ? (v.groundId ?? mById.get(v.matchId)?.groundId) : undefined
      if (!gid) continue
      out.set(gid, [...(out.get(gid) ?? []), p.path])
    }
    return out
  }, [])
}
