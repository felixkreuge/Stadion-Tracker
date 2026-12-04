import { useLiveQuery } from 'dexie-react-hooks'
import { Crosshair, Home as HomeIcon, LogOut, RefreshCw, Search, Star, X } from 'lucide-react'
import { useState } from 'react'
import { Chip } from '../../components/ui/Chip'
import { PageHeader } from '../../components/ui/PageHeader'
import { Perforation, Ticket } from '../../components/ui/Ticket'
import { signIn, signUp, syncNow, usernameOf, useSession } from '../../lib/auth'
import { db } from '../../lib/db/schema'
import { searchClubs } from '../../lib/db/pull'
import { toggleFavorite, useFavorites } from '../../lib/favorites'
import { getPosition } from '../../lib/geo'
import { geocode, setHome, useHome } from '../../lib/home'
import { supabase } from '../../lib/supabase/client'

export default function AccountPage() {
  const { session, ready } = useSession()
  const name = usernameOf(session)

  return (
    <div className="flex flex-col gap-4 pb-6">
      <PageHeader kicker="Dauerkarte" title="Konto" account={false} />
      <div className="px-4">
        {!supabase ? (
          <Ticket className="p-5 text-ink-soft">Lokaler Modus: Alle Daten liegen nur auf diesem Gerät.</Ticket>
        ) : !ready ? null : session ? (
          <SeasonTicket name={name ?? '?'} />
        ) : (
          <AuthForm />
        )}
      </div>
      <HomeEditor />
      <FavoritesEditor />
    </div>
  )
}

function SeasonTicket({ name }: { name: string }) {
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const stats = useLiveQuery(async () => ({ visits: await db.visits.count(), pending: await db.outbox.count() }), [])
  return (
    <Ticket className="overflow-hidden" notch="64%">
      <div className="bg-pitch px-5 pt-4 pb-5 text-paper">
        <div className="font-mono text-[11px] tracking-[0.2em] uppercase opacity-80">Groundhopper-Ausweis</div>
        <div className="mt-1 font-display text-5xl leading-none">{name}</div>
        <div className="mt-2 font-mono text-xs opacity-80">{stats?.visits ?? 0} Spiele · {stats?.pending ? `${stats.pending} warten auf Sync` : 'alles synchron'}</div>
      </div>
      <Perforation className="my-0" />
      <div className="flex flex-col gap-2 p-4">
        <button className="btn" disabled={busy} onClick={async () => {
          setBusy(true)
          const r = await syncNow()
          setBusy(false)
          setMsg(`${r.up} hochgeladen · ${r.down} Spiele geladen`)
        }}>
          <RefreshCw size={18} className={busy ? 'animate-spin' : ''} /> Jetzt synchronisieren
        </button>
        {msg && <p className="text-center font-mono text-xs text-ink-soft">{msg}</p>}
        <button className="btn-ghost self-center" onClick={() => supabase!.auth.signOut()}><LogOut size={16} /> Abmelden</button>
      </div>
    </Ticket>
  )
}

function AuthForm() {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const err = mode === 'login' ? await signIn(username, password) : await signUp(username, password)
    setBusy(false)
    if (err) setError(err)
  }

  return (
    <Ticket className="p-5">
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-carton p-1">
        {(['login', 'signup'] as const).map((m) => (
          <button key={m} type="button" onClick={() => { setMode(m); setError(null) }}
            className={`rounded-lg py-2 font-display text-xl tracking-wider ${mode === m ? 'bg-card text-ink shadow-ticket' : 'text-ink-soft'}`}>
            {m === 'login' ? 'Anmelden' : 'Registrieren'}
          </button>
        ))}
      </div>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <label className="flex flex-col gap-1">
          <span className="label">Benutzername</span>
          <input className="input" autoCapitalize="none" autoCorrect="off" autoComplete="username" value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">Passwort</span>
          <input className="input" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </label>
        {mode === 'signup' && (
          <p className="text-xs text-ink-soft">Ohne E-Mail – merk dir dein Passwort gut, es lässt sich nicht zurücksetzen.</p>
        )}
        {error && <p className="rounded-lg bg-stamp/10 px-3 py-2 text-sm font-medium text-stamp-dark">{error}</p>}
        <button className="btn btn-stamp mt-1" disabled={busy || username.length < 3 || password.length < (mode === 'signup' ? 8 : 1)}>
          {busy ? '…' : mode === 'login' ? 'Anmelden' : 'Konto anlegen'}
        </button>
      </form>
    </Ticket>
  )
}

function FavoritesEditor() {
  const favs = useFavorites()
  const [term, setTerm] = useState('')
  const [hits, setHits] = useState<string[]>([])

  async function search(t: string) {
    setTerm(t)
    setHits(t.trim().length >= 2 ? await searchClubs(t) : [])
  }

  return (
    <section className="flex flex-col gap-2 px-4">
      <h2 className="flex items-center gap-2 text-3xl"><Star size={22} className="fill-gold text-gold" /> Lieblingsvereine</h2>
      <div className="flex flex-wrap gap-2">
        {[...favs].sort().map((f) => (
          <Chip key={f} active onClick={() => toggleFavorite(f)}>{f} <X size={14} /></Chip>
        ))}
        {favs.size === 0 && <p className="text-sm text-ink-soft">Noch keine. Favoriten kannst du in der Spielsuche oder hier markieren.</p>}
      </div>
      <input className="input" placeholder="Verein suchen …" value={term} onChange={(e) => void search(e.target.value)} />
      {hits.length > 0 && (
        <ul className="divide-y divide-ink/10 rounded-xl bg-card">
          {hits.map((h) => (
            <li key={h}>
              <button className="flex w-full items-center justify-between px-3 py-2.5 text-left" onClick={() => toggleFavorite(h)}>
                {h}
                <Star size={18} className={favs.has(h) ? 'fill-gold text-gold' : 'text-ink-faint'} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function HomeEditor() {
  const home = useHome()
  const [editing, setEditing] = useState(false)
  const [term, setTerm] = useState('')
  const [hits, setHits] = useState<{ lat: number; lng: number; label: string }[]>([])
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function pick(h: { lat: number; lng: number; label: string }) {
    setBusy(true)
    await setHome(h)
    setBusy(false)
    setEditing(false); setHits([]); setTerm('')
    setMsg('Heimatort gespeichert – Kilometer aller Besuche neu berechnet.')
  }

  return (
    <section className="flex flex-col gap-2 px-4">
      <h2 className="flex items-center gap-2 text-3xl"><HomeIcon size={22} className="text-pitch" /> Heimatort</h2>
      <p className="text-sm text-ink-soft">Daraus berechnet die App deine Reisekilometer (Luftlinie × 1,25, hin und zurück). Andere sehen nur Kilometer, nie den Ort.</p>
      {home && !editing ? (
        <div className="flex items-center justify-between rounded-xl bg-card px-3 py-2.5">
          <span className="font-semibold">{home.label || 'Gesetzt'}</span>
          <button className="btn-ghost text-stamp" onClick={() => setEditing(true)}>Ändern</button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <button className="btn" disabled={busy} onClick={async () => {
            setBusy(true)
            try { const p = await getPosition(); await pick({ ...p, label: 'Mein Zuhause' }) } catch { setMsg('Standort nicht verfügbar – such stattdessen deine Adresse.') }
            setBusy(false)
          }}><Crosshair size={18} /> Ich bin gerade zu Hause</button>
          <form className="relative" onSubmit={async (e) => { e.preventDefault(); setHits(await geocode(term)) }}>
            <Search size={18} className="absolute top-3 left-3 text-ink-faint" />
            <input className="input pl-10" placeholder="Ort oder Adresse suchen, Enter" value={term} onChange={(e) => setTerm(e.target.value)} />
          </form>
          {hits.length > 0 && (
            <ul className="divide-y divide-ink/10 rounded-xl bg-card">
              {hits.map((h) => (
                <li key={`${h.lat},${h.lng}`}><button className="w-full px-3 py-2.5 text-left" onClick={() => void pick(h)}>{h.label}</button></li>
              ))}
            </ul>
          )}
        </div>
      )}
      {msg && <p className="font-mono text-xs text-ink-soft">{msg}</p>}
    </section>
  )
}
