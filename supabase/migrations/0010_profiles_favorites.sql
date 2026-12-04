-- Benutzername-Login (Pseudo-Mail <name>@users.stadion-tracker.app) + Lieblingsvereine

create table public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  username   text not null unique check (username ~ '^[a-z0-9_.-]{3,20}$'),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for select to authenticated using (user_id = auth.uid());
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ? 'username' then
    insert into public.profiles (user_id, username) values (new.id, new.raw_user_meta_data->>'username');
  end if;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.favorite_clubs (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  club_name  text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, club_name)
);
alter table public.favorite_clubs enable row level security;
create policy "own favorites" on public.favorite_clubs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.favorite_clubs to authenticated;
grant all on public.favorite_clubs to service_role;
