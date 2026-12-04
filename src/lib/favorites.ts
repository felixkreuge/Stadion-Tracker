import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db/schema'
import { enqueue, flushOutbox } from './db/sync'

export function useFavorites(): Set<string> {
  return useLiveQuery(async () => new Set((await db.favorites.toArray()).map((f) => f.clubName)), []) ?? new Set()
}

export async function toggleFavorite(clubName: string) {
  const existing = await db.favorites.get(clubName)
  if (existing) {
    await db.favorites.delete(clubName)
    await enqueue('favorite_clubs', clubName, 'delete')
  } else {
    await db.favorites.put({ clubName, createdAt: new Date().toISOString() })
    await enqueue('favorite_clubs', clubName, 'upsert')
  }
  void flushOutbox()
}
