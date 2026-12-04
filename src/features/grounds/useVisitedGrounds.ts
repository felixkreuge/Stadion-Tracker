import { useLiveQuery } from 'dexie-react-hooks'
import { db, visitGroundId, type Ground, type Match, type Visit } from '../../lib/db/schema'

export type VisitedGround = Ground & { visits: number; first: string; last: string; no: number }
export type GroundVisit = { visit: Visit; match: Match }

/** Besuchte Grounds (chronologisch nach Erstbesuch nummeriert) + Besuche je Ground. */
export function useVisitedGrounds() {
  return useLiveQuery(async () => {
    const [visits, gs] = await Promise.all([db.visits.toArray(), db.grounds.toArray()])
    const matches = await db.matches.bulkGet(visits.map((v) => v.matchId))
    const byGround = new Map<string, GroundVisit[]>()
    visits.forEach((v, i) => {
      const m = matches[i]
      const gid = m ? visitGroundId(v, m) : undefined
      if (!m || !gid) return
      byGround.set(gid, [...(byGround.get(gid) ?? []), { visit: v, match: m }])
    })
    const grounds = gs
      .filter((g) => byGround.has(g.id))
      .map((g) => {
        const list = byGround.get(g.id)!.sort((a, b) => a.match.kickoff.localeCompare(b.match.kickoff))
        return { ...g, visits: list.length, first: list[0].match.kickoff, last: list[list.length - 1].match.kickoff, no: 0 }
      })
      .sort((a, b) => a.first.localeCompare(b.first))
      .map((g, i): VisitedGround => ({ ...g, no: i + 1 }))
    return { grounds, byGround }
  }, [])
}
