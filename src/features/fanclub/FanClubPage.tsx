import { ChevronRight, KeyRound, Plus, Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BottomSheet } from '../../components/ui/BottomSheet'
import { Crest } from '../../components/ui/Crest'
import { PageHeader } from '../../components/ui/PageHeader'
import { Ticket } from '../../components/ui/Ticket'
import { useSession } from '../../lib/auth'
import { searchClubs } from '../../lib/db/pull'
import { clubLogo, FAN_CLUB_COLORS, ROLE_LABEL, joinFanClub, myFanClubs, saveFanClub, type FanClub, type Role } from '../../lib/fanclubs'

type MyClub = FanClub & { role: Role; members: number }


export default function FanClubPage() {
  const { session, ready } = useSession()
  const navigate = useNavigate()
  const [clubs, setClubs] = useState<MyClub[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [code, setCode] = useState('')
  const [joinMsg, setJoinMsg] = useState<string | null>(null)

  const load = useCallback(() => {
    myFanClubs().then(setClubs).catch(() => setError('Fanclubs konnten nicht geladen werden – bist du online?'))
  }, [])
  useEffect(() => { if (session) load() }, [session, load])

  if (!ready) return null
  if (!session) {
    return (
      <div className="flex flex-col gap-4 pb-8">
        <PageHeader kicker="Gemeinsam unterwegs" title="Fanclub" />
        <Ticket className="mx-4 flex flex-col gap-3 p-5" notch="50%">
          <Users size={32} className="text-stamp" />
          <p>Fanclubs verbinden dich mit deinen Mitfahrern: gemeinsame Statistiken, wer war wo, wer reist am meisten.</p>
          <Link to="/account" className="btn btn-stamp">Anmelden oder Konto anlegen</Link>
        </Ticket>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 pb-8">
      <PageHeader kicker="Gemeinsam unterwegs" title="Fanclub" />

      <section className="flex flex-col gap-3 px-4">
        {clubs?.map((c) => (
          <Link key={c.id} to={`/fanclub/${c.id}`}><MembershipCard club={c} role={c.role} members={c.members} compact /></Link>
        ))}
        {clubs?.length === 0 && (
          <p className="text-sm text-ink-soft">Du bist noch in keinem Fanclub. Gründe einen oder tritt mit einem Einladungscode bei.</p>
        )}
        {error && <p className="text-sm text-stamp-dark">{error}</p>}
      </section>

      <section className="flex flex-col gap-2 px-4">
        <button className="btn btn-stamp" onClick={() => setCreating(true)}><Plus size={18} /> Fanclub gründen</button>
        <form className="flex gap-2" onSubmit={async (e) => {
          e.preventDefault()
          setJoinMsg(null)
          const r = await joinFanClub(code.trim())
          if (r.error) return setJoinMsg(r.error)
          navigate(`/fanclub/${r.id}`)
        }}>
          <input className="input font-mono uppercase" placeholder="Einladungscode" value={code} maxLength={12}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          <button className="btn shrink-0" disabled={code.length < 6}><KeyRound size={16} /> Beitreten</button>
        </form>
        {joinMsg && <p className="text-sm text-stamp-dark">{joinMsg}</p>}
      </section>

      <BottomSheet open={creating} onClose={() => setCreating(false)} title="Fanclub gründen">
        <FanClubForm onSaved={(id) => { setCreating(false); navigate(`/fanclub/${id}`) }} />
      </BottomSheet>
    </div>
  )
}

/** „Mitgliedsausweis“ in Vereinsfarbe. */
export function MembershipCard({ club, role, members, compact = false, children }: {
  club: FanClub; role?: Role; members?: number; compact?: boolean; children?: React.ReactNode
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl p-4 text-paper shadow-ticket" style={{ background: club.color }}>
      <div className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full border-[14px] border-paper/10" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/25 to-transparent" />
      <div className="relative flex items-center gap-3">
        <span className="rounded-full bg-paper p-1.5"><Crest name={club.club_name} src={club.club_logo ?? undefined} size={compact ? 36 : 52} /></span>
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10px] tracking-[0.25em] uppercase opacity-80">Mitgliedsausweis · {club.club_name}</div>
          <div className={`font-display leading-[0.95] break-words ${compact ? 'line-clamp-2 text-3xl' : 'text-[2.6rem]'}`}>{club.name}</div>
          <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] opacity-85">
            {members != null && <span className="flex items-center gap-1"><Users size={12} />{members}</span>}
            {role && <span>· {ROLE_LABEL[role]}</span>}
          </div>
        </div>
        {compact && <ChevronRight className="opacity-70" />}
      </div>
      {!compact && club.description && <p className="relative mt-3 text-sm opacity-90">{club.description}</p>}
      {children && <div className="relative mt-3">{children}</div>}
    </div>
  )
}

export function FanClubForm({ initial, onSaved }: { initial?: FanClub; onSaved: (id: string) => void }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [club, setClub] = useState(initial?.club_name ?? '')
  const [term, setTerm] = useState('')
  const [hits, setHits] = useState<string[]>([])
  const [color, setColor] = useState(initial?.color ?? FAN_CLUB_COLORS[0])
  const [description, setDescription] = useState(initial?.description ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => {
      e.preventDefault()
      setBusy(true)
      const logo = club === initial?.club_name ? initial.club_logo : await clubLogo(club)
      const r = await saveFanClub({ id: initial?.id, name, club_name: club, club_logo: logo, color, description })
      setBusy(false)
      if (r.error) return setError(r.error)
      onSaved(r.id!)
    }}>
      <label className="flex flex-col gap-1">
        <span className="label">Name</span>
        <input className="input" placeholder="z. B. Südwest-Crew" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      <div className="flex flex-col gap-1">
        <span className="label">Verein</span>
        {club ? (
          <div className="flex items-center gap-2 rounded-xl bg-card px-3 py-2.5">
            <Crest name={club} size={24} />
            <span className="flex-1 font-semibold">{club}</span>
            {initial && <span className="text-xs text-ink-faint">nicht änderbar</span>}
            {!initial && <button type="button" className="btn-ghost text-sm" onClick={() => setClub('')}>ändern</button>}
          </div>
        ) : (
          <>
            <input className="input" placeholder="Verein suchen …" value={term}
              onChange={async (e) => { setTerm(e.target.value); setHits(e.target.value.trim().length >= 2 ? await searchClubs(e.target.value) : []) }} />
            {hits.length > 0 && (
              <ul className="max-h-48 divide-y divide-ink/10 overflow-y-auto rounded-xl bg-card">
                {hits.map((h) => (
                  <li key={h}><button type="button" className="w-full px-3 py-2.5 text-left" onClick={() => { setClub(h); setHits([]); setTerm('') }}>{h}</button></li>
                ))}
              </ul>
            )}
            <p className="text-xs text-ink-soft">Der Fanclub zeigt nur Spiele dieses Vereins.</p>
          </>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <span className="label">Farbe</span>
        <div className="flex flex-wrap gap-2">
          {FAN_CLUB_COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Farbe ${c}`} onClick={() => setColor(c)}
              className={`h-9 w-9 rounded-full border-4 transition ${color === c ? 'scale-110 border-paper ring-2 ring-ink' : 'border-paper'}`} style={{ background: c }} />
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1">
        <span className="label">Beschreibung (optional)</span>
        <textarea className="input min-h-20" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>

      {error && <p className="text-sm text-stamp-dark">{error}</p>}
      <button className="btn btn-stamp" disabled={busy || name.trim().length < 2 || !club}>
        {busy ? '…' : initial ? 'Speichern' : 'Fanclub gründen'}
      </button>
    </form>
  )
}

/** Einladungslink …/fanclub/beitreten/CODE */
export function JoinPage() {
  const { code } = useParams<{ code: string }>()
  const { session, ready } = useSession()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ready || !session || !code) return
    joinFanClub(code).then((r) => (r.error ? setError(r.error) : navigate(`/fanclub/${r.id}`, { replace: true })))
  }, [ready, session, code, navigate])

  return (
    <div className="flex flex-col gap-4 pb-8">
      <PageHeader kicker="Einladung" title="Fanclub beitreten" account={false} />
      <Ticket className="mx-4 flex flex-col gap-3 p-5" notch="50%">
        {!ready ? null : !session ? (
          <>
            <p>Melde dich an, um dem Fanclub mit Code <b className="font-mono">{code}</b> beizutreten. Danach den Link einfach nochmal öffnen.</p>
            <Link to="/account" className="btn btn-stamp">Anmelden</Link>
          </>
        ) : error ? (
          <>
            <p className="text-stamp-dark">{error}</p>
            <Link to="/fanclub" className="btn">Zu meinen Fanclubs</Link>
          </>
        ) : <p className="font-mono text-sm text-ink-faint">Trete bei …</p>}
      </Ticket>
    </div>
  )
}
