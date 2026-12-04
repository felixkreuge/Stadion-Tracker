import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { pullUserData, refreshLocalGrounds } from './db/pull'
import { fillTravelKm } from './home'
import { flushOutbox } from './db/sync'
import { supabase } from './supabase/client'

export const USERNAME_RE = /^[a-z0-9_.-]{3,20}$/
const DOMAIN = 'users.stadion-tracker.app'
export const usernameOf = (s: Session | null) =>
  (s?.user.user_metadata?.username as string | undefined) ?? s?.user.email?.replace(`@${DOMAIN}`, '') ?? null

export function useSession(): { session: Session | null; ready: boolean } {
  const [state, setState] = useState<{ session: Session | null; ready: boolean }>({ session: null, ready: !supabase })
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, ready: true }))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setState({ session: s, ready: true }))
    return () => data.subscription.unsubscribe()
  }, [])
  return state
}

export async function syncNow(): Promise<{ up: number; down: number }> {
  const up = await flushOutbox()
  const down = await pullUserData()
  // neue Stadion-Koordinaten übernehmen und fehlende Reisekilometer nachtragen
  await refreshLocalGrounds()
  await fillTravelKm()
  return { up, down }
}

export async function signIn(username: string, password: string): Promise<string | null> {
  if (!supabase) return 'Kein Server konfiguriert'
  const u = username.trim().toLowerCase()
  const { error } = await supabase.auth.signInWithPassword({ email: `${u}@${DOMAIN}`, password })
  if (error) return error.message.includes('Invalid login') ? 'Benutzername oder Passwort falsch' : error.message
  void syncNow()
  return null
}

export async function signUp(username: string, password: string): Promise<string | null> {
  if (!supabase) return 'Kein Server konfiguriert'
  const u = username.trim().toLowerCase()
  if (!USERNAME_RE.test(u)) return 'Benutzername: 3–20 Zeichen, nur a–z, 0–9, _ . -'
  if (password.length < 8) return 'Passwort: mindestens 8 Zeichen'
  const { data, error } = await supabase.functions.invoke('signup', { body: { username: u, password } })
  if (error) {
    // FunctionsHttpError: Text aus der Antwort holen
    const ctx = (error as { context?: Response }).context
    const body = ctx ? await ctx.json().catch(() => null) : null
    return (body?.error as string | undefined) ?? data?.error ?? 'Registrierung fehlgeschlagen'
  }
  return signIn(u, password)
}
