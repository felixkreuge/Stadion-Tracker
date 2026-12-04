-- Automatischer Spiel-Import (API-Football)

alter table public.grounds add column api_venue_id integer unique;
alter table public.competitions add column season integer;

-- Welche Wettbewerbe nachts synchronisiert werden (API-Football league ids)
create table public.sync_competitions (
  api_league_id integer primary key,
  name          text not null,
  level         smallint,
  kind          text not null default 'league',
  enabled       boolean not null default true
);
alter table public.sync_competitions enable row level security;
create policy "read sync competitions" on public.sync_competitions for select to authenticated using (true);

-- Gesicherte IDs. Regionalligen werden per `?discover=1` der Edge Function ermittelt und nachgetragen.
insert into public.sync_competitions (api_league_id, name, level, kind) values
  (78,  'Bundesliga',             1, 'league'),
  (79,  '2. Bundesliga',          2, 'league'),
  (80,  '3. Liga',                3, 'league'),
  (81,  'DFB-Pokal',              null, 'cup'),
  (2,   'UEFA Champions League',  null, 'international'),
  (3,   'UEFA Europa League',     null, 'international'),
  (848, 'UEFA Conference League', null, 'international')
on conflict do nothing;

-- Spielsuche für die App: Spiele an einem Tag / mit einem Verein
create index matches_home_name_idx on public.matches (lower(home_name));
create index matches_away_name_idx on public.matches (lower(away_name));
