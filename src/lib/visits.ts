import { db, newId, visitGroundId, type Match } from './db/schema'
import { enqueue, flushOutbox } from './db/sync'

/** Alle Ground-IDs, die man schon besucht hat. */
export async function visitedGroundIds(exceptVisit?: string): Promise<Set<string>> {
  const visits = (await db.visits.toArray()).filter((v) => v.id !== exceptVisit)
  const matches = await db.matches.bulkGet(visits.map((v) => v.matchId))
  return new Set(visits.map((v, i) => visitGroundId(v, matches[i] ?? undefined)).filter((g): g is string => !!g))
}

/** Besuch speichern. Gibt zurück, ob es ein neuer Ground ist (→ Stempel). */
export async function saveVisit(match: Match, opts: { groundId?: string; notes?: string; rating?: number }): Promise<{ newGround: boolean; visitId: string }> {
  const ground = opts.groundId ?? match.groundId
  const before = await visitedGroundIds()
  const id = newId()
  await db.visits.add({
    id,
    matchId: match.id,
    groundId: opts.groundId && opts.groundId !== match.groundId ? opts.groundId : undefined,
    notes: opts.notes?.trim() || undefined,
    rating: opts.rating || undefined,
    createdAt: new Date().toISOString(),
  })
  await enqueue('visits', id)
  void flushOutbox()
  return { newGround: !!ground && !before.has(ground), visitId: id }
}

export async function deleteVisit(id: string) {
  await db.visits.delete(id)
  await enqueue('visits', id, 'delete')
  void flushOutbox()
}
