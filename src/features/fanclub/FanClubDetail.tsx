import { ArrowLeft, Copy, LogOut, Pencil, RefreshCw, Share2, Shield, Trash2, UserMinus, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BottomSheet } from '../../components/ui/BottomSheet'
import { Chip } from '../../components/ui/Chip'
import { Crest } from '../../components/ui/Crest'
import { StatCounter } from '../../components/ui/StatCounter'
import { Perforation, Ticket } from '../../components/ui/Ticket'
import { usernameOf, useSession } from '../../lib/auth'
import {
  addMember, clubVisits, deleteFanClub, fixtures, getFanClub, inviteLink, members as loadMembers, removeMember, renewCode, setRole,
  ROLE_LABEL, type ClubVisit, type FanClub, type Fixture, type Member,
} from '../../lib/fanclubs'
import { formatKm } from '../../lib/home'
import { seasonLabel, seasonRange, seasonStart } from '../../lib/ranges'
import { FanClubForm, MembershipCard } from './FanClubPage'

const CURRENT_SEASON = seasonStart(new Date())
const NOW_ISO = new Date().toISOString()
/** Gleiches Spiel aus verschiedenen Quellen zusammenführen. */
const gameKey = (kickoff: string, home: string, away: string) => `${kickoff.slice(0, 10)}|${home}|${away}`
const initials = (u: string) => u.slice(0, 2).toUpperCase()

export default function FanClubDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useSession()
  const me = session?.user.id
  const [club, setClub] = useState<FanClub | null | undefined>(undefined)
  const [members, setMembers] = useState<Member[]>([])
  const [visits, setVisits] = useState<ClubVisit[]>([])
  const [season, setSeason] = useState<number | 'all'>(CURRENT_SEASON)
  const [games, setGames] = useState<Fixture[]>([])
  const [editing, setEditing] = useState(false)
  const [showUpcoming, setShowUpcoming] = useState(false)
  // Spielplan: Duplikate verschiedener Quellen entfernen, gespielte Partien zuerst (neueste oben), danach kommende
  const schedule = useMemo(() => {
    const seen = new Set<string>()
    const uniq = games.filter((g) => { const k = gameKey(g.kickoff, g.home_name, g.away_name); if (seen.has(k)) return false; seen.add(k); return true })
    return [...uniq.filter((g) => g.kickoff < NOW_ISO).reverse(), ...uniq.filter((g) => g.kickoff >= NOW_ISO)]
  }, [games])
  const upcoming = schedule.filter((g) => g.kickoff >= NOW_ISO).length

  const fetchAll = useCallback((fc: string) => Promise.all([getFanClub(fc), loadMembers(fc), clubVisits(fc)]), [])
  const apply = ([c, m, v]: Awaited<ReturnType<typeof fetchAll>>) => { setClub(c); setMembers(m); setVisits(v) }
  const reload = useCallback(async () => { if (id) apply(await fetchAll(id)) }, [id, fetchAll])
  useEffect(() => {
    if (!id) return
    let live = true
    fetchAll(id).then((r) => { if (live) apply(r) })
    return () => { live = false }
  }, [id, fetchAll])

  useEffect(() => {
    if (!club || season === 'all') return
    const r = seasonRange(season)
    void fixtures(club.club_name, r.from, r.to).then(setGames)
  }, [club, season])

  const myRole = members.find((m) => m.user_id === me)?.role
  const canManage = myRole === 'owner' || myRole === 'admin'

  const seasonsWithVisits = useMemo(() => {
    const s = new Set(visits.map((v) => seasonStart(new Date(v.kickoff))))
    s.add(CURRENT_SEASON)
    return [...s].sort((a, b) => b - a)
  }, [visits])

  const inSeason = useMemo(() => {
    if (season === 'all') return visits
    const r = seasonRange(season)
    return visits.filter((v) => { const d = new Date(v.kickoff); return d >= r.from && d < r.to })
  }, [visits, season])

  const stats = useMemo(() => {
    if (!club) return null
    const attended = new Map<string, Set<string>>() // Spiel → Benutzer
    for (const v of inSeason) {
      const k = gameKey(v.kickoff, v.home_name, v.away_name)
      attended.set(k, (attended.get(k) ?? new Set()).add(v.username))
    }
    const played = games.filter((g) => g.kickoff < NOW_ISO)
    const playedKeys = new Set(played.map((g) => gameKey(g.kickoff, g.home_name, g.away_name)))
    const covered = [...playedKeys].filter((k) => attended.has(k)).length
    const homeGames = played.filter((g) => g.home_name === club.club_name)
    const homeCovered = homeGames.filter((g) => attended.has(gameKey(g.kickoff, g.home_name, g.away_name))).length
    const awayCovered = covered - homeCovered
    const grounds = new Set(inSeason.map((v) => v.ground_id).filter(Boolean)).size
    const km = inSeason.reduce((s, v) => s + (v.travel_km ?? 0), 0)

    const board = new Map<string, { username: string; games: number; km: number; away: number }>()
    for (const m of members) board.set(m.username, { username: m.username, games: 0, km: 0, away: 0 })
    for (const v of inSeason) {
      const b = board.get(v.username) ?? { username: v.username, games: 0, km: 0, away: 0 }
      b.games++
      b.km += v.travel_km ?? 0
      if (v.away_name === club.club_name) b.away++
      board.set(v.username, b)
    }
    return {
      attended, played: played.length, covered, homeGames: homeGames.length, homeCovered,
      awayGames: played.length - homeGames.length, awayCovered, grounds, km,
      visits: inSeason.length, board: [...board.values()],
    }
  }, [club, inSeason, games, members])

  if (club === undefined) return <p className="p-6 font-mono text-sm text-ink-faint">Lade …</p>
  if (club === null) {
    return (
      <div className="flex flex-col gap-3 p-6">
        <p>Diesen Fanclub gibt es nicht (mehr) oder du bist kein Mitglied.</p>
        <button className="btn" onClick={() => navigate('/fanclub')}>Zu meinen Fanclubs</button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 pb-10">
      <div className="flex items-center gap-2 px-4 pt-[calc(.75rem+env(safe-area-inset-top))]">
        <button onClick={() => navigate('/fanclub')} aria-label="Zurück" className="rounded-full bg-card p-2 shadow-ticket"><ArrowLeft size={20} /></button>
        <span className="label flex-1">Fanclub</span>
        {canManage && <button className="btn-ghost" onClick={() => setEditing(true)}><Pencil size={16} /> Bearbeiten</button>}
      </div>

      <div className="px-4">
        <MembershipCard club={club} role={myRole} members={members.length}>
          <div className="flex -space-x-2">
            {members.slice(0, 12).map((m) => (
              <span key={m.user_id} title={m.username}
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 font-mono text-[11px] font-bold"
                style={{ borderColor: club.color, background: '#fbf6ea', color: club.color }}>{initials(m.username)}</span>
            ))}
          </div>
        </MembershipCard>
      </div>

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4">
        {seasonsWithVisits.map((s) => <Chip key={s} active={season === s} onClick={() => setSeason(s)}>{seasonLabel(s)}</Chip>)}
        <Chip active={season === 'all'} onClick={() => setSeason('all')}>Gesamt</Chip>
      </div>

      {stats && (
        <section className="flex flex-col gap-3 px-4">
          {season !== 'all' && (
            <Ticket className="p-4" notch="50%">
              <div className="label">Spiele abgedeckt</div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-6xl leading-none" style={{ color: club.color }}><StatCounter value={stats.covered} /></span>
                <span className="font-display text-3xl text-ink-faint">/ {stats.played}</span>
              </div>
              <p className="text-sm text-ink-soft">
                {stats.played === 0 ? 'Noch keine Spiele in dieser Saison.' : `Bei ${stats.covered} von ${stats.played} gespielten ${club.club_name}-Spielen war mindestens einer von euch dabei.`}
              </p>
              {stats.played > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Coverage label="Heim" done={stats.homeCovered} total={stats.homeGames} color={club.color} />
                  <Coverage label="Auswärts" done={stats.awayCovered} total={stats.awayGames} color={club.color} />
                </div>
              )}
            </Ticket>
          )}
          <div className="grid grid-cols-3 gap-2">
            <Mini label="Besuche" value={stats.visits} />
            <Mini label="Grounds" value={stats.grounds} />
            <Mini label="km gesamt" value={Math.round(stats.km)} />
          </div>
        </section>
      )}

      {stats && <Leaderboard board={stats.board} color={club.color} me={usernameOf(session) ?? undefined} />}

      {season !== 'all' && stats && games.length > 0 && (
        <section className="flex flex-col gap-2 px-4">
          <h2 className="text-3xl">Spielplan {seasonLabel(season)}</h2>
          <div className="flex flex-col gap-1.5">
            {(showUpcoming ? schedule : schedule.filter((g) => g.kickoff < NOW_ISO)).map((g) => {
              const who = [...(stats.attended.get(gameKey(g.kickoff, g.home_name, g.away_name)) ?? [])]
              const home = g.home_name === club.club_name
              const opp = home ? g.away_name : g.home_name
              const future = g.kickoff >= NOW_ISO
              return (
                <div key={g.id} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${who.length ? 'bg-card shadow-ticket' : 'bg-card/50'} ${future ? 'opacity-60' : ''}`}>
                  <span className="w-11 shrink-0 font-mono text-[10px] leading-tight text-ink-faint">
                    {new Date(g.kickoff).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}<br />{home ? 'Heim' : 'Ausw.'}
                  </span>
                  <Crest name={opp} size={20} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{home ? 'vs.' : '@'} {opp}</span>
                  {!future && g.home_goals != null && <span className="font-mono text-xs text-ink-soft">{g.home_goals}:{g.away_goals}</span>}
                  <span className="flex -space-x-1.5">
                    {who.slice(0, 4).map((u) => (
                      <span key={u} title={u} className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-card font-mono text-[9px] font-bold text-paper" style={{ background: club.color }}>{initials(u)}</span>
                    ))}
                    {who.length > 4 && <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-ink font-mono text-[9px] text-paper">+{who.length - 4}</span>}
                  </span>
                </div>
              )
            })}
          </div>
          {upcoming > 0 && (
            <button className="btn-ghost justify-center text-sm" onClick={() => setShowUpcoming((v) => !v)}>
              {showUpcoming ? 'Kommende Spiele ausblenden' : `+ ${upcoming} kommende Spiele`}
            </button>
          )}
        </section>
      )}

      <MembersSection club={club} members={members} myRole={myRole} me={me} onChange={reload} onLeft={() => navigate('/fanclub')} />

      <BottomSheet open={editing} onClose={() => setEditing(false)} title="Fanclub bearbeiten">
        <FanClubForm initial={club} onSaved={() => { setEditing(false); void reload() }} />
        {myRole === 'owner' && (
          <button className="btn-ghost mt-4 w-full justify-center text-stamp-dark" onClick={async () => {
            if (!confirm(`„${club.name}“ wirklich löschen? Alle Mitgliedschaften gehen verloren. Eure Besuche bleiben erhalten.`)) return
            const err = await deleteFanClub(club.id)
            if (err) return alert(err)
            navigate('/fanclub', { replace: true })
          }}><Trash2 size={16} /> Fanclub löschen</button>
        )}
      </BottomSheet>
    </div>
  )
}

function Coverage({ label, done, total, color }: { label: string; done: number; total: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between font-mono text-[11px] text-ink-soft"><span>{label}</span><span>{done}/{total}</span></div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-carton">
        <div className="h-full rounded-full transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%`, background: color }} />
      </div>
    </div>
  )
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <Ticket className="px-2 py-3 text-center" notch="50%">
      <div className="font-display text-3xl leading-none"><StatCounter value={value} /></div>
      <div className="label mt-1 !text-[9px]">{label}</div>
    </Ticket>
  )
}

type Row = { username: string; games: number; km: number; away: number }
const BOARDS: { key: keyof Omit<Row, 'username'>; label: string; fmt: (n: number) => string }[] = [
  { key: 'games', label: 'Spiele', fmt: (n) => String(n) },
  { key: 'km', label: 'Kilometer', fmt: (n) => formatKm(n) },
  { key: 'away', label: 'Auswärts', fmt: (n) => String(n) },
]

/** Anzeigetafel: wer war am häufigsten dabei, wer reist am meisten. */
function Leaderboard({ board, color, me }: { board: Row[]; color: string; me?: string }) {
  const [by, setBy] = useState<(typeof BOARDS)[number]['key']>('games')
  const conf = BOARDS.find((b) => b.key === by)!
  const rows = [...board].sort((a, b) => b[by] - a[by] || a.username.localeCompare(b.username))
  const max = Math.max(1, ...rows.map((r) => r[by]))
  return (
    <section className="flex flex-col gap-2 px-4">
      <h2 className="text-3xl">Anzeigetafel</h2>
      <div className="flex gap-2">
        {BOARDS.map((b) => <Chip key={b.key} active={by === b.key} onClick={() => setBy(b.key)}>{b.label}</Chip>)}
      </div>
      <div className="overflow-hidden rounded-2xl bg-ink p-3 text-paper shadow-ticket">
        {rows.map((r, i) => (
          <div key={r.username} className="flex items-center gap-3 border-b border-dashed border-paper/15 py-2 last:border-0">
            <span className="w-6 text-center font-display text-2xl" style={{ color: i === 0 && r[by] > 0 ? '#d4a017' : undefined }}>{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className={`truncate font-mono text-sm uppercase ${r.username === me ? 'text-gold' : ''}`}>{r.username}</div>
              <div className="mt-1 h-1.5 rounded-full bg-paper/10">
                <div className="h-full rounded-full" style={{ width: `${(r[by] / max) * 100}%`, background: color === '#1f1b16' ? '#c0392b' : color }} />
              </div>
            </div>
            <span className="font-display text-2xl tabular-nums">{conf.fmt(r[by])}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function MembersSection({ club, members, myRole, me, onChange, onLeft }: {
  club: FanClub; members: Member[]; myRole?: Member['role']; me?: string; onChange: () => Promise<void>; onLeft: () => void
}) {
  const canManage = myRole === 'owner' || myRole === 'admin'
  const [code, setCode] = useState(club.invite_code)
  const [username, setUsername] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const link = inviteLink(code)

  return (
    <section className="flex flex-col gap-2 px-4">
      <h2 className="text-3xl">Mitglieder</h2>

      {canManage && (
        <Ticket className="flex flex-col gap-2 p-4" notch="50%">
          <div className="label">Einladen</div>
          <div className="flex items-center gap-2">
            <span className="flex-1 font-display text-4xl tracking-widest" style={{ color: club.color }}>{code}</span>
            <button className="btn-ghost" aria-label="Neuen Code erzeugen" onClick={async () => {
              if (!confirm('Neuen Code erzeugen? Der alte Link funktioniert dann nicht mehr.')) return
              const c = await renewCode(club.id)
              if (c) setCode(c)
            }}><RefreshCw size={16} /></button>
          </div>
          <div className="flex gap-2">
            {'share' in navigator && (
              <button className="btn btn-stamp flex-1" onClick={() => void navigator.share({ title: club.name, text: `Komm in unseren Fanclub „${club.name}“ (${club.club_name})!`, url: link }).catch(() => {})}>
                <Share2 size={16} /> Teilen
              </button>
            )}
            <button className="btn flex-1" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
              <Copy size={16} /> {copied ? 'Kopiert' : 'Link kopieren'}
            </button>
          </div>
          <Perforation className="my-1" />
          <form className="flex gap-2" onSubmit={async (e) => {
            e.preventDefault()
            setMsg(null)
            const err = await addMember(club.id, username.trim().toLowerCase())
            if (err) return setMsg(err)
            setUsername('')
            await onChange()
          }}>
            <input className="input" placeholder="Benutzername" value={username} autoCapitalize="none" onChange={(e) => setUsername(e.target.value)} />
            <button className="btn shrink-0" disabled={username.trim().length < 3}><UserPlus size={16} /> Hinzufügen</button>
          </form>
          {msg && <p className="text-sm text-stamp-dark">{msg}</p>}
        </Ticket>
      )}

      <ul className="divide-y divide-ink/10 rounded-xl bg-card">
        {members.map((m) => (
          <li key={m.user_id} className="flex items-center gap-3 px-3 py-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full font-mono text-xs font-bold text-paper" style={{ background: club.color }}>{initials(m.username)}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{m.username}{m.user_id === me && <span className="text-ink-faint"> (du)</span>}</div>
              <div className="font-mono text-[10px] text-ink-faint uppercase">{ROLE_LABEL[m.role]} · seit {new Date(m.joined_at).toLocaleDateString('de-DE', { month: '2-digit', year: 'numeric' })}</div>
            </div>
            {myRole === 'owner' && m.role !== 'owner' && (
              <button className="btn-ghost" aria-label={m.role === 'admin' ? 'Vorstand entziehen' : 'Zum Vorstand machen'} title={m.role === 'admin' ? 'Vorstand entziehen' : 'Zum Vorstand machen'}
                onClick={async () => { await setRole(club.id, m.user_id, m.role === 'admin' ? 'member' : 'admin'); await onChange() }}>
                <Shield size={16} className={m.role === 'admin' ? 'fill-gold text-gold' : ''} />
              </button>
            )}
            {canManage && m.role !== 'owner' && m.user_id !== me && (myRole === 'owner' || m.role === 'member') && (
              <button className="btn-ghost text-stamp-dark" aria-label="Entfernen" onClick={async () => {
                if (!confirm(`${m.username} aus dem Fanclub entfernen?`)) return
                const err = await removeMember(club.id, m.user_id)
                if (err) alert(err)
                await onChange()
              }}><UserMinus size={16} /></button>
            )}
          </li>
        ))}
      </ul>

      {myRole && myRole !== 'owner' && me && (
        <button className="btn-ghost justify-center text-stamp-dark" onClick={async () => {
          if (!confirm(`„${club.name}“ verlassen?`)) return
          const err = await removeMember(club.id, me)
          if (err) return alert(err)
          onLeft()
        }}><LogOut size={16} /> Fanclub verlassen</button>
      )}
    </section>
  )
}
