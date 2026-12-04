import { supabase } from './supabase/client'

export interface FanClub {
  id: string
  name: string
  club_name: string
  club_logo: string | null
  description: string | null
  color: string
  invite_code: string
  created_by: string
  created_at: string
}

export type Role = 'owner' | 'admin' | 'member'
export const ROLE_LABEL: Record<Role, string> = { owner: 'Gründer', admin: 'Vorstand', member: 'Mitglied' }
export interface Member { user_id: string; username: string; role: Role; joined_at: string }
export interface ClubVisit {
  user_id: string
  username: string
  match_id: string
  kickoff: string
  home_name: string
  away_name: string
  home_goals: number | null
  away_goals: number | null
  competition: string | null
  ground_id: string | null
  ground_name: string | null
  travel_km: number | null
}
export interface Fixture {
  id: string
  kickoff: string
  home_name: string
  away_name: string
  home_goals: number | null
  away_goals: number | null
  competition: string | null
}

export const FAN_CLUB_COLORS = ['#2f6b3a', '#c0392b', '#1d4e89', '#1f1b16', '#d4a017', '#6b2d5c', '#0e7c7b', '#e67e22']

function db() {
  if (!supabase) throw new Error('Kein Server konfiguriert')
  return supabase
}
const msg = (e: { message: string } | null) => (e ? e.message.replace(/^.*?:\s*/, '') : null)

export async function myFanClubs(): Promise<(FanClub & { role: Role; members: number })[]> {
  const { data: auth } = await db().auth.getUser()
  if (!auth.user) return []
  const { data, error } = await db().from('fan_clubs').select('*, fan_club_members(user_id, role)').order('created_at')
  if (error) throw error
  return (data ?? []).map((f) => {
    const members = (f.fan_club_members ?? []) as { user_id: string; role: Role }[]
    return { ...(f as FanClub), role: members.find((m) => m.user_id === auth.user!.id)?.role ?? 'member', members: members.length }
  })
}

export async function getFanClub(id: string): Promise<FanClub | null> {
  const { data } = await db().from('fan_clubs').select('*').eq('id', id).maybeSingle()
  return (data as FanClub) ?? null
}

export async function saveFanClub(f: Partial<FanClub> & Pick<FanClub, 'name' | 'club_name' | 'color'>): Promise<{ id?: string; error?: string }> {
  const row = { name: f.name.trim(), club_name: f.club_name, club_logo: f.club_logo ?? null, description: f.description?.trim() || null, color: f.color }
  if (f.id) {
    const { error } = await db().from('fan_clubs').update(row).eq('id', f.id)
    return error ? { error: error.message } : { id: f.id }
  }
  const { data, error } = await db().from('fan_clubs').insert(row).select('id').single()
  return error ? { error: error.message } : { id: data.id }
}

export async function deleteFanClub(id: string) {
  const { error } = await db().from('fan_clubs').delete().eq('id', id)
  return msg(error)
}

export async function joinFanClub(code: string): Promise<{ id?: string; error?: string }> {
  const { data, error } = await db().rpc('join_fan_club', { code })
  return error ? { error: msg(error)! } : { id: data as string }
}

export async function addMember(fc: string, username: string) {
  const { error } = await db().rpc('add_fan_club_member', { fc, uname: username })
  return msg(error)
}

export async function removeMember(fc: string, userId: string) {
  const { error } = await db().from('fan_club_members').delete().eq('fan_club_id', fc).eq('user_id', userId)
  return msg(error)
}

export async function setRole(fc: string, userId: string, role: 'admin' | 'member') {
  const { error } = await db().from('fan_club_members').update({ role }).eq('fan_club_id', fc).eq('user_id', userId)
  return msg(error)
}

export async function renewCode(fc: string): Promise<string | null> {
  const { data } = await db().rpc('renew_fan_club_code', { fc })
  return (data as string) ?? null
}

export async function members(fc: string): Promise<Member[]> {
  const { data } = await db().rpc('fan_club_member_list', { fc })
  return (data ?? []) as Member[]
}

export async function clubVisits(fc: string): Promise<ClubVisit[]> {
  const { data } = await db().rpc('fan_club_visits', { fc })
  return ((data ?? []) as ClubVisit[]).map((v) => ({ ...v, travel_km: v.travel_km != null ? Number(v.travel_km) : null }))
}

/** Alle Spiele des Vereins in einem Zeitraum (öffentliche Spielplandaten). */
export async function fixtures(club: string, from: Date, to: Date): Promise<Fixture[]> {
  const name = `"${club.replace(/"/g, '')}"`
  const { data } = await db().from('matches')
    .select('id, kickoff, home_name, away_name, home_goals, away_goals, competitions(name)')
    .or(`home_name.eq.${name},away_name.eq.${name}`)
    .gte('kickoff', from.toISOString()).lt('kickoff', to.toISOString())
    .order('kickoff')
  return ((data ?? []) as unknown as (Omit<Fixture, 'competition'> & { competitions: { name: string } | null })[])
    .map((m) => ({ ...m, competition: m.competitions?.name ?? null }))
}

/** Wappen eines Vereins (aus der Vereinstabelle). */
export async function clubLogo(club: string): Promise<string | null> {
  const { data } = await db().from('clubs').select('logo_url').eq('name', club).not('logo_url', 'is', null).limit(1).maybeSingle()
  return data?.logo_url ?? null
}

export const inviteLink = (code: string) => `${location.origin}${import.meta.env.BASE_URL}fanclub/beitreten/${code}`
