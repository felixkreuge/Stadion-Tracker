import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { MapPin, Plus, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BottomSheet } from '../../components/ui/BottomSheet'
import { Crest } from '../../components/ui/Crest'
import { PageHeader } from '../../components/ui/PageHeader'
import { Stamp } from '../../components/ui/Stamp'
import { Perforation, Ticket } from '../../components/ui/Ticket'
import { db, visitGroundId, type Ground, type Match, type Visit } from '../../lib/db/schema'
import { seasonOf } from '../../lib/season'
import { deleteVisit } from '../../lib/visits'
import { MatchTicketHead } from './TrackSheet'
import { TravelKmEditor, VisitPhotos } from './VisitExtras'

type Row = { visit: Visit; match: Match; ground?: Ground; no: number; firstAtGround: boolean; inferred: boolean; season: string; divider?: boolean }

export default function VisitList() {
  const [open, setOpen] = useState<Row | null>(null)
  const rows = useLiveQuery(async () => {
    const [visits, grounds] = await Promise.all([db.visits.toArray(), db.grounds.toArray()])
    const matches = await db.matches.bulkGet(visits.map((v) => v.matchId))
    const gById = new Map(grounds.map((g) => [g.id, g]))
    const list = visits
      .map((v, i) => ({ visit: v, match: matches[i] }))
      .filter((r): r is { visit: Visit; match: Match } => !!r.match)
      .sort((a, b) => a.match.kickoff.localeCompare(b.match.kickoff))
    const seen = new Set<string>()
    return list
      .map((r, i): Row => {
        const gid = visitGroundId(r.visit, r.match)
        const firstAtGround = !!gid && !seen.has(gid)
        if (gid) seen.add(gid)
        return { ...r, ground: gid ? gById.get(gid) : undefined, no: i + 1, firstAtGround, inferred: !r.visit.groundId && !!r.match.groundInferred, season: seasonOf(r.match.kickoff) }
      })
      .reverse()
      .map((r, i, all) => ({ ...r, divider: i === 0 || all[i - 1].season !== r.season }))
  }, [])
  const pending = useLiveQuery(() => db.outbox.count(), [])

  return (
    <div className="flex flex-col pb-6">
      <PageHeader kicker="Ticketsammlung" title="Meine Spiele"
        right={pending ? <span className="mb-1 rounded-full bg-gold/20 px-2 py-0.5 font-mono text-[11px] text-ink-soft">{pending} offline</span> : null} />
      {rows && rows.length === 0 && (
        <div className="px-4">
          <Ticket className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <Stamp rotate={-6} className="text-3xl">Noch leer</Stamp>
            <p className="text-ink-soft">Dein erstes Ticket wartet. Such ein Spiel – auch aus vergangenen Saisons.</p>
            <Link to="/add" className="btn btn-stamp"><Plus size={18} /> Spiel erfassen</Link>
          </Ticket>
        </div>
      )}
      <div className="flex flex-col gap-3 px-4">
        {rows?.map((r, i) => {
          const { season, divider } = r
          return (
            <div key={r.visit.id} className="flex flex-col gap-3">
              {divider && (
                <div className="mt-2 flex items-center gap-3">
                  <span className="h-0.5 flex-1 bg-ink/15" />
                  <span className="font-display text-2xl tracking-wider text-ink-soft">Saison {season}</span>
                  <span className="h-0.5 flex-1 bg-ink/15" />
                </div>
              )}
              <motion.button
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 8) * 0.04 }}
                className="text-left"
                onClick={() => setOpen(r)}
              >
                <VisitTicket row={r} />
              </motion.button>
            </div>
          )
        })}
      </div>
      <BottomSheet open={!!open} onClose={() => setOpen(null)} title={open ? `Ticket No. ${String(open.no).padStart(3, '0')}` : ''}>
        {open && <VisitDetail row={open} onDone={() => setOpen(null)} />}
      </BottomSheet>
    </div>
  )
}

function VisitTicket({ row: { match, ground, no, firstAtGround, inferred, visit } }: { row: Row }) {
  const d = new Date(match.kickoff)
  return (
    <Ticket className="grid grid-cols-[1fr_auto] overflow-hidden" notch="50%">
      <div className="relative min-w-0 p-3 pr-2">
        <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.15em] text-ink-faint uppercase">
          <span className="truncate">{match.competition ?? 'Freundschaftsspiel'}</span>
        </div>
        <div className="mt-1.5 grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1">
          <Crest name={match.homeName} src={match.homeLogo} size={22} />
          <span className="truncate font-semibold">{match.homeName}</span>
          <span className="font-display text-2xl leading-none">{match.homeGoals ?? '–'}</span>
          <Crest name={match.awayName} src={match.awayLogo} size={22} />
          <span className="truncate font-semibold">{match.awayName}</span>
          <span className="font-display text-2xl leading-none">{match.awayGoals ?? '–'}</span>
        </div>
        <div className="mt-2 flex items-center gap-1 truncate text-xs text-ink-soft">
          <MapPin size={12} className="shrink-0 text-stamp" />
          <span className="truncate">{ground ? `${inferred ? '~ ' : ''}${ground.name}` : 'Stadion unbekannt'}</span>
          {visit.rating ? <span className="ml-auto flex shrink-0 items-center gap-0.5 text-gold"><Star size={11} className="fill-gold" />{visit.rating}</span> : null}
        </div>
        {firstAtGround && (
          <div className="pointer-events-none absolute top-2 right-1">
            <Stamp rotate={-14} className="px-1.5 py-0.5 text-[13px] opacity-80">Neuer Ground</Stamp>
          </div>
        )}
      </div>
      <div className="flex w-[4.6rem] flex-col items-center justify-center border-l-2 border-dashed border-ink/15 bg-carton/50 py-3 text-center">
        <span className="font-mono text-[9px] tracking-[0.2em] text-ink-faint">NO.</span>
        <span className="font-display text-3xl leading-none text-stamp">{String(no).padStart(3, '0')}</span>
        <span className="mt-1 font-mono text-[10px] text-ink-soft">{d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}</span>
        <span className="font-mono text-[10px] text-ink-soft">{d.getFullYear()}</span>
      </div>
    </Ticket>
  )
}

function VisitDetail({ row, onDone }: { row: Row; onDone: () => void }) {
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="flex flex-col gap-4">
      <Ticket notch="70%">
        <MatchTicketHead match={row.match} />
        <Perforation />
        <div className="flex items-center gap-2 px-4 py-3 text-sm">
          <MapPin size={16} className="text-stamp" />
          {row.ground ? `${row.inferred ? '~ ' : ''}${row.ground.name}${row.ground.city ? `, ${row.ground.city}` : ''}` : 'Stadion unbekannt'}
        </div>
      </Ticket>
      {row.visit.rating ? (
        <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={22} className={n <= row.visit.rating! ? 'fill-gold text-gold' : 'text-ink/20'} />)}</div>
      ) : null}
      {row.visit.notes && <p className="rounded-xl bg-card p-3 whitespace-pre-wrap text-ink-soft">{row.visit.notes}</p>}
      <TravelKmEditor visitId={row.visit.id} />
      <VisitPhotos visitId={row.visit.id} />
      {confirm ? (
        <div className="flex gap-2">
          <button className="btn flex-1 bg-card text-ink" onClick={() => setConfirm(false)}>Abbrechen</button>
          <button className="btn btn-stamp flex-1" onClick={async () => { await deleteVisit(row.visit.id); onDone() }}>Wirklich löschen</button>
        </div>
      ) : (
        <button className="btn-ghost self-center text-stamp" onClick={() => setConfirm(true)}><Trash2 size={16} /> Besuch löschen</button>
      )}
    </div>
  )
}
