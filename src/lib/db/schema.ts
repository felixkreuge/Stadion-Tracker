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
  homeLogo?: string
  awayLogo?: string
  homeGoals?: number
  awayGoals?: number
  groundId?: string
  /** Stadion nur abgeleitet (heutiges Heimstadion), nicht aus der Quelle */
  groundInferred?: boolean
  competition?: string
  source: 'api' | 'manual'
}

export interface Visit {
  id: string
  matchId: string
  /** Abweichendes Stadion (überschreibt match.groundId) */
  groundId?: string
  notes?: string
  rating?: number
  createdAt: string
}

export interface Favorite {
  clubName: string
  createdAt: string
}

/** Änderungen, die noch zu Supabase müssen (Offline-Queue). */
export interface OutboxEntry {
  seq?: number
  table: 'grounds' | 'matches' | 'visits' | 'favorite_clubs'
  op: 'upsert' | 'delete'
  rowId: string
  createdAt: string
}

export const db = new Dexie('stadion-tracker') as Dexie & {
  grounds: EntityTable<Ground, 'id'>
  matches: EntityTable<Match, 'id'>
  visits: EntityTable<Visit, 'id'>
  favorites: EntityTable<Favorite, 'clubName'>
  outbox: EntityTable<OutboxEntry, 'seq'>
}

db.version(1).stores({
  grounds: 'id, name, city',
  matches: 'id, kickoff, groundId, homeName, awayName',
  visits: 'id, matchId, createdAt',
  outbox: '++seq, table, rowId',
})

db.version(2).stores({
  visits: 'id, matchId, groundId, createdAt',
  favorites: 'clubName',
})

export const newId = () => crypto.randomUUID()

/** Stadion eines Besuchs: eigene Korrektur vor Spieldaten. */
export const visitGroundId = (v: Visit, m?: Match) => v.groundId ?? m?.groundId
