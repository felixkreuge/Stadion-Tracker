-- Stadion-Tracker: Grundschema
-- Trennung Ground ≠ Verein ≠ Spiel ≠ Besuch

create extension if not exists postgis with schema extensions;

-- ---------------------------------------------------------------- Stammdaten
create table public.grounds (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  city        text,
  country     text,                       -- ISO-3166 alpha-2
  capacity    integer,
  kind        text not null default 'stadium'
              check (kind in ('stadium', 'pitch', 'artificial', 'arena')),
  sport       text not null default 'football',
  status      text not null default 'active'
              check (status in ('active', 'demolished', 'closed')),
  geom        geography(point, 4326),
  osm_id      text unique,
  created_by  uuid references auth.users (id),
  created_at  timestamptz not null default now()
);
create index grounds_geom_idx on public.grounds using gist (geom);

create table public.ground_names (
  id         uuid primary key default gen_random_uuid(),
  ground_id  uuid not null references public.grounds (id) on delete cascade,
  name       text not null,
  valid_from date,
  valid_to   date
);

create table public.clubs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  country    text,
  logo_url   text,
  api_id     integer unique,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.club_grounds (
  club_id    uuid not null references public.clubs (id) on delete cascade,
  ground_id  uuid not null references public.grounds (id) on delete cascade,
  valid_from date,
  valid_to   date,
  primary key (club_id, ground_id, valid_from)
);

create table public.competitions (
  id       uuid primary key default gen_random_uuid(),
  name     text not null,
  country  text,
  level    smallint,                      -- 1 = Bundesliga … 11 = Kreisklasse C
  kind     text not null default 'league'
           check (kind in ('league', 'cup', 'friendly', 'international')),
  api_id   integer unique
);

create table public.matches (
  id             uuid primary key default gen_random_uuid(),
  kickoff        timestamptz not null,
  home_club_id   uuid references public.clubs (id),
  away_club_id   uuid references public.clubs (id),
  home_name      text not null,           -- Freitext, falls kein Club-Datensatz (Amateur)
  away_name      text not null,
  home_goals     smallint,
  away_goals     smallint,
  ground_id      uuid references public.grounds (id),
  competition_id uuid references public.competitions (id),
  source         text not null default 'manual' check (source in ('api', 'manual')),
  api_id         integer unique,
  created_by     uuid references auth.users (id),
  created_at     timestamptz not null default now()
);
create index matches_kickoff_idx on public.matches (kickoff);

-- ---------------------------------------------------------------- Nutzerdaten
create table public.visits (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  match_id        uuid not null references public.matches (id),
  notes           text,
  rating          smallint check (rating between 1 and 5),
  attendance      integer,
  ticket_price    numeric(8, 2),
  companions      text,
  travel_km       numeric(8, 1),
  counts_override boolean,                -- null = Hopping-Regeln entscheiden
  created_at      timestamptz not null default now(),
  unique (user_id, match_id)
);

create table public.visit_photos (
  id         uuid primary key default gen_random_uuid(),
  visit_id   uuid not null references public.visits (id) on delete cascade,
  path       text not null,               -- Supabase-Storage-Pfad
  kind       text default 'other' check (kind in ('ticket', 'ground', 'choreo', 'other'))
);

create table public.hopping_rules (
  user_id             uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  competitive_only    boolean not null default false,
  friendlies_count    boolean not null default true,
  women_youth_count   boolean not null default true,
  min_minutes         smallint not null default 90
);

-- ---------------------------------------------------------------- RLS
alter table public.grounds       enable row level security;
alter table public.ground_names  enable row level security;
alter table public.clubs         enable row level security;
alter table public.club_grounds  enable row level security;
alter table public.competitions  enable row level security;
alter table public.matches       enable row level security;
alter table public.visits        enable row level security;
alter table public.visit_photos  enable row level security;
alter table public.hopping_rules enable row level security;

-- Stammdaten: alle angemeldeten Nutzer lesen; anlegen darf jeder Angemeldete,
-- ändern nur, wer den Datensatz angelegt hat (API-Daten schreibt die Edge Function per service_role).
create policy "read grounds"  on public.grounds for select to authenticated using (true);
create policy "add grounds"   on public.grounds for insert to authenticated with check (created_by = auth.uid());
create policy "edit grounds"  on public.grounds for update to authenticated using (created_by = auth.uid());

create policy "read ground names" on public.ground_names for select to authenticated using (true);
create policy "read club grounds" on public.club_grounds for select to authenticated using (true);
create policy "read competitions" on public.competitions for select to authenticated using (true);

create policy "read clubs" on public.clubs for select to authenticated using (true);
create policy "add clubs"  on public.clubs for insert to authenticated with check (created_by = auth.uid());

create policy "read matches" on public.matches for select to authenticated using (true);
create policy "add matches"  on public.matches for insert to authenticated
  with check (created_by = auth.uid() and source = 'manual');
create policy "edit matches" on public.matches for update to authenticated
  using (created_by = auth.uid() and source = 'manual');

create policy "own visits" on public.visits for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own visit photos" on public.visit_photos for all to authenticated
  using (exists (select 1 from public.visits v where v.id = visit_id and v.user_id = auth.uid()))
  with check (exists (select 1 from public.visits v where v.id = visit_id and v.user_id = auth.uid()));

create policy "own rules" on public.hopping_rules for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- Nähe-Suche
create or replace function public.grounds_nearby(lat double precision, lng double precision, radius_m integer default 5000)
returns table (id uuid, name text, city text, kind text, distance_m double precision, lat double precision, lng double precision)
language sql stable security invoker
set search_path = public, extensions
as $$
  select g.id, g.name, g.city, g.kind,
         st_distance(g.geom, st_makepoint(lng, lat)::geography) as distance_m,
         st_y(g.geom::geometry) as lat, st_x(g.geom::geometry) as lng
  from public.grounds g
  where st_dwithin(g.geom, st_makepoint(lng, lat)::geography, radius_m)
  order by distance_m
  limit 50;
$$;

-- Neue Grounds mit Koordinaten anlegen (PostGIS-Typ ist per REST unhandlich)
create or replace function public.add_ground(
  p_id uuid, p_name text, p_city text, p_kind text, lat double precision, lng double precision
) returns uuid
language sql volatile security invoker
set search_path = public, extensions
as $$
  insert into public.grounds (id, name, city, kind, geom, created_by)
  values (p_id, p_name, p_city, coalesce(p_kind, 'pitch'),
          case when lat is null then null else st_makepoint(lng, lat)::geography end,
          auth.uid())
  on conflict (id) do nothing
  returning id;
$$;
