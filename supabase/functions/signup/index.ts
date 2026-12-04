// Registrierung mit Benutzername + Passwort (ohne E-Mail-Bestätigung).
// POST { username, password } → legt Nutzer mit Pseudo-Mail an; Login danach per signInWithPassword.
import { createClient } from 'npm:@supabase/supabase-js@2'

const DOMAIN = 'users.stadion-tracker.app'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'Nur POST' })

  let body: { username?: string; password?: string }
  try { body = await req.json() } catch { return reply(400, { error: 'Ungültige Anfrage' }) }

  const username = (body.username ?? '').trim().toLowerCase()
  const password = body.password ?? ''
  if (!/^[a-z0-9_.-]{3,20}$/.test(username)) {
    return reply(400, { error: 'Benutzername: 3–20 Zeichen, nur a–z, 0–9, _ . -' })
  }
  if (password.length < 8) return reply(400, { error: 'Passwort: mindestens 8 Zeichen' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: taken } = await admin.from('profiles').select('user_id').eq('username', username).maybeSingle()
  if (taken) return reply(409, { error: 'Benutzername ist schon vergeben' })

  const { error } = await admin.auth.admin.createUser({
    email: `${username}@${DOMAIN}`,
    password,
    email_confirm: true,
    user_metadata: { username },
  })
  if (error) {
    const exists = /already|registered|exists/i.test(error.message)
    return reply(exists ? 409 : 500, { error: exists ? 'Benutzername ist schon vergeben' : error.message })
  }
  return reply(200, { ok: true })
})
