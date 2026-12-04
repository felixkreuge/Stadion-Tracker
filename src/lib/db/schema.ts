import Dexie, { type EntityTable } from 'dexie'

export type GroundKind = 'stadium' | 'pitch' | 'artificial' | 'arena'

export interface Ground {
  id: string
  name: string
  city?: string
  kind: GroundKind
  lat?: number
  lng?: number
}

export interface Match {
  id: string
  kickoff: string // ISO
  homeName: string
  awayName: string
  homeGoals?: number
  awayGoals?: number
  groundId?: string
  competition?: string
  source: 'api' | 'manual'
}

export interface Visit {
  id: string
  matchId: string
  notes?: string
  rating?: number
  createdAt: string
}

/** Änderungen, die noch zu Supabase müssen (Offline-Queue). */
export interface OutboxEntry {
  seq?: number
  table: 'grounds' | 'matches' | 'visits'
  op: 'upsert' | 'delete'
  rowId: string
  createdAt: string
}

export const db = new Dexie('stadion-tracker') as Dexie & {
  grounds: EntityTable<Ground, 'id'>
  matches: EntityTable<Match, 'id'>
  visits: EntityTable<Visit, 'id'>
  outbox: EntityTable<OutboxEntry, 'seq'>
}

db.version(1).stores({
  grounds: 'id, name, city',
  matches: 'id, kickoff, groundId, homeName, awayName',
  visits: 'id, matchId, createdAt',
  outbox: '++seq, table, rowId',
})

export const newId = () => crypto.randomUUID()
