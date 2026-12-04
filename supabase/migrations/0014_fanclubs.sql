-- Fanclubs: genau ein Verein je Fanclub, Mitglieder per Einladungscode

create table public.fan_clubs (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 2 and 60),
  club_name   text not null,
  club_logo   text,
  description text check (length(description) <= 500),
  color       text not null default '#2f6b3a' check (color ~ '^#[0-9a-fA-F]{6}$'),
  invite_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  created_by  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.fan_club_members (
  fan_club_id uuid not null references public.fan_clubs (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at   timestamptz not null default now(),
  primary key (fan_club_id, user_id)
);
create index fan_club_members_user_idx on public.fan_club_members (user_id);

alter table public.fan_clubs enable row level security;
alter table public.fan_club_members enable row level security;

-- Rolle des aktuellen Nutzers (security definer, damit die Policies nicht rekursiv werden)
create or replace function public.fan_club_role(fc uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.fan_club_members where fan_club_id = fc and user_id = auth.uid()
$$;

create policy "members read club"   on public.fan_clubs for select to authenticated
  using (public.fan_club_role(id) is not null);
create policy "create club"         on public.fan_clubs for insert to authenticated
  with check (created_by = auth.uid());
create policy "admins edit club"    on public.fan_clubs for update to authenticated
  using (public.fan_club_role(id) in ('owner', 'admin'));
create policy "owner deletes club"  on public.fan_clubs for delete to authenticated
  using (public.fan_club_role(id) = 'owner');

create policy "members read members" on public.fan_club_members for select to authenticated
  using (public.fan_club_role(fan_club_id) is not null);
-- austreten (nicht als Owner) bzw. Admins entfernen Mitglieder (nie den Owner)
create policy "leave or remove"      on public.fan_club_members for delete to authenticated
  using (role <> 'owner' and (user_id = auth.uid() or public.fan_club_role(fan_club_id) in ('owner', 'admin')));
create policy "owner sets roles"     on public.fan_club_members for update to authenticated
  using (public.fan_club_role(fan_club_id) = 'owner' and role <> 'owner')
  with check (role in ('admin', 'member'));

grant select, insert, update, delete on public.fan_clubs to authenticated;
grant select, update, delete on public.fan_club_members to authenticated;
grant all on public.fan_clubs, public.fan_club_members to service_role;

-- Ersteller wird automatisch Owner
create or replace function public.fan_club_add_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.fan_club_members (fan_club_id, user_id, role) values (new.id, new.created_by, 'owner');
  return new;
end $$;
create trigger fan_club_created after insert on public.fan_clubs
  for each row execute function public.fan_club_add_owner();
revoke execute on function public.fan_club_add_owner() from public, anon, authenticated;

-- Beitreten per Code
create or replace function public.join_fan_club(code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare fc uuid;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  select id into fc from public.fan_clubs where invite_code = upper(trim(code));
  if fc is null then raise exception 'Einladungscode ungültig'; end if;
  insert into public.fan_club_members (fan_club_id, user_id) values (fc, auth.uid()) on conflict do nothing;
  return fc;
end $$;

-- Admins fügen per Benutzername hinzu
create or replace function public.add_fan_club_member(fc uuid, uname text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if coalesce(public.fan_club_role(fc), '') not in ('owner', 'admin') then raise exception 'Keine Berechtigung'; end if;
  select user_id into uid from public.profiles where username = lower(trim(uname));
  if uid is null then raise exception 'Benutzer nicht gefunden'; end if;
  insert into public.fan_club_members (fan_club_id, user_id) values (fc, uid) on conflict do nothing;
end $$;

-- Neuer Einladungscode
create or replace function public.renew_fan_club_code(fc uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare c text := upper(substr(md5(gen_random_uuid()::text), 1, 8));
begin
  if coalesce(public.fan_club_role(fc), '') not in ('owner', 'admin') then raise exception 'Keine Berechtigung'; end if;
  update public.fan_clubs set invite_code = c where id = fc;
  return c;
end $$;

-- Mitglieder mit Benutzernamen (profiles sind sonst privat)
create or replace function public.fan_club_member_list(fc uuid)
returns table (user_id uuid, username text, role text, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.username, m.role, m.joined_at
  from public.fan_club_members m join public.profiles p on p.user_id = m.user_id
  where m.fan_club_id = fc and public.fan_club_role(fc) is not null
  order by m.joined_at
$$;

-- Besuche aller Mitglieder – NUR bei Spielen des Fanclub-Vereins
create or replace function public.fan_club_visits(fc uuid)
returns table (user_id uuid, username text, match_id uuid, kickoff timestamptz, home_name text, away_name text,
               home_goals smallint, away_goals smallint, competition text, ground_id uuid, ground_name text, travel_km numeric)
language sql stable security definer set search_path = '' as $$
  select v.user_id, p.username, m.id, m.kickoff, m.home_name, m.away_name, m.home_goals::smallint, m.away_goals::smallint,
         c.name, coalesce(v.ground_id, m.ground_id), g.name, v.travel_km
  from public.fan_clubs f
  join public.fan_club_members fm on fm.fan_club_id = f.id
  join public.visits v on v.user_id = fm.user_id
  join public.matches m on m.id = v.match_id and (m.home_name = f.club_name or m.away_name = f.club_name)
  join public.profiles p on p.user_id = v.user_id
  left join public.competitions c on c.id = m.competition_id
  left join public.grounds g on g.id = coalesce(v.ground_id, m.ground_id)
  where f.id = fc and public.fan_club_role(fc) is not null
  order by m.kickoff desc
$$;

revoke execute on function public.fan_club_role(uuid), public.join_fan_club(text), public.add_fan_club_member(uuid, text),
  public.renew_fan_club_code(uuid), public.fan_club_member_list(uuid), public.fan_club_visits(uuid) from public, anon;
grant execute on function public.fan_club_role(uuid), public.join_fan_club(text), public.add_fan_club_member(uuid, text),
  public.renew_fan_club_code(uuid), public.fan_club_member_list(uuid), public.fan_club_visits(uuid) to authenticated;
