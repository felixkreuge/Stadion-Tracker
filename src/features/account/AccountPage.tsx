import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { pullVisits } from '../../lib/db/pull'
import { flushOutbox } from '../../lib/db/sync'
import { supabase } from '../../lib/supabase/client'

export default function AccountPage() {
  const [session, setSession] = useState<Session | null>(null)
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      if (s) void flushOutbox().then(() => pullVisits())
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabase) {
    return (
      <div className="p-4">
        <h1 className="mb-2 text-xl font-bold">Konto</h1>
        <p className="card text-neutral-400">
          Lokaler Modus: Alle Daten liegen nur auf diesem Gerät. Für Sync zwischen Geräten
          <code className="mx-1">VITE_SUPABASE_URL</code> und <code className="mx-1">VITE_SUPABASE_PUBLISHABLE_KEY</code> in
          <code className="mx-1">.env.local</code> setzen.
        </p>
      </div>
    )
  }

  async function sendLink() {
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL } })
    setMsg(error ? error.message : 'Login-Link ist unterwegs – schau in dein Postfach.')
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      <h1 className="text-xl font-bold">Konto</h1>
      {session ? (
        <div className="card flex flex-col gap-3">
          <p>Angemeldet als {session.user.email}</p>
          <button className="btn" onClick={async () => { const up = await flushOutbox(); const down = await pullVisits(); setMsg(`${up} Änderungen hochgeladen, ${down} Besuche geladen`) }}>Jetzt synchronisieren</button>
          <button className="text-sm text-neutral-400" onClick={() => supabase!.auth.signOut()}>Abmelden</button>
        </div>
      ) : (
        <div className="card flex flex-col gap-3">
          <input className="input" type="email" placeholder="E-Mail" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn" disabled={!email.includes('@')} onClick={sendLink}>Login-Link senden</button>
        </div>
      )}
      {msg && <p className="text-sm text-neutral-400">{msg}</p>}
    </div>
  )
}
