import { supabase } from '../supabase/client'
import { db, type OutboxEntry } from './schema'

export async function enqueue(table: OutboxEntry['table'], rowId: string, op: OutboxEntry['op'] = 'upsert') {
  await db.outbox.add({ table, rowId, op, createdAt: new Date().toISOString() })
}

async function pushEntry(e: OutboxEntry): Promise<void> {
  if (!supabase) throw new Error('Supabase nicht konfiguriert')

  if (e.table === 'favorite_clubs') {
    const fav = e.op === 'upsert' ? await db.favorites.get(e.rowId) : undefined
    const { error } = fav
      ? await supabase.from('favorite_clubs').upsert({ club_name: fav.clubName }, { onConflict: 'user_id,club_name', ignoreDuplicates: true })
      : await supabase.from('favorite_clubs').delete().eq('club_name', e.rowId)
    if (error) throw error
    return
  }

  if (e.op === 'delete') {
    const { error } = await supabase.from(e.table).delete().eq('id', e.rowId)
    if (error) throw error
    return
  }

  if (e.table === 'grounds') {
    const g = await db.grounds.get(e.rowId)
    if (!g) return
    const { error } = await supabase.rpc('add_ground', {
      p_id: g.id, p_name: g.name, p_city: g.city ?? null, p_kind: g.kind,
      lat: g.lat ?? null, lng: g.lng ?? null,
    })
    if (error) throw error
  } else if (e.table === 'matches') {
    const m = await db.matches.get(e.rowId)
    if (!m || m.source !== 'manual') return
    const { data: user } = await supabase.auth.getUser()
    const { error } = await supabase.from('matches').upsert({
      id: m.id, kickoff: m.kickoff, home_name: m.homeName, away_name: m.awayName,
      home_goals: m.homeGoals ?? null, away_goals: m.awayGoals ?? null,
      ground_id: m.groundId ?? null, source: 'manual', created_by: user.user?.id,
    })
    if (error) throw error
  } else {
    const v = await db.visits.get(e.rowId)
    if (!v) return
    const { error } = await supabase.from('visits').upsert({
      id: v.id, match_id: v.matchId, ground_id: v.groundId ?? null, notes: v.notes ?? null, rating: v.rating ?? null,
      travel_km: v.travelKm ?? null, travel_km_manual: v.travelKmManual ?? false,
    })
    if (error) throw error
  }
}

let running = false

/** Arbeitet die Outbox in Reihenfolge ab; stoppt beim ersten Fehler (z.B. offline). */
export async function flushOutbox(): Promise<number> {
  if (!supabase || running || !navigator.onLine) return 0
  const { data } = await supabase.auth.getSession()
  if (!data.session) return 0
  running = true
  let done = 0
  try {
    for (const e of await db.outbox.orderBy('seq').toArray()) {
      await pushEntry(e)
      await db.outbox.delete(e.seq!)
      done++
    }
  } catch (err) {
    console.warn('Sync unterbrochen', err)
  } finally {
    running = false
  }
  return done
}

export function startAutoSync() {
  window.addEventListener('online', () => void flushOutbox())
  void flushOutbox()
}
