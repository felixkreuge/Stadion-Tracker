-- Stadion-Anreicherung (Wikidata/Commons), eigene Fotos, Heimatort + Reisekilometer

-- Grounds: Koordinaten als lesbare Spalten + Foto
alter table public.grounds
  add column photo_url    text,
  add column photo_credit text,
  add column wikidata_id  text,
  add column enriched_at  timestamptz,
  add column lat double precision generated always as (extensions.st_y(geom::extensions.geometry)) stored,
  add column lng double precision generated always as (extensions.st_x(geom::extensions.geometry)) stored;

-- Heimstadien je Liga in der laufenden Saison (für „14/18 Bundesliga-Stadien“)
create or replace view public.league_grounds with (security_invoker = true) as
select distinct c.name as competition, m.ground_id
from public.matches m
join public.competitions c on c.id = m.competition_id
where m.ground_id is not null
  and m.source = 'api'
  and m.kickoff >= make_date(extract(year from now() - interval '6 months')::int, 7, 1)
  and m.kickoff <  make_date(extract(year from now() - interval '6 months')::int + 1, 7, 1);
grant select on public.league_grounds to anon, authenticated;

-- Heimatort (nur Koordinaten + selbst gewählte Bezeichnung; sichtbar nur für sich selbst)
alter table public.profiles
  add column home_lat   double precision,
  add column home_lng   double precision,
  add column home_label text;
create policy "update own profile" on public.profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant update (home_lat, home_lng, home_label) on public.profiles to authenticated;

-- Reisekilometer je Besuch (travel_km existiert schon): manuell korrigiert?
alter table public.visits add column travel_km_manual boolean not null default false;

-- Eigene Fotos: privater Bucket, je Nutzer ein Ordner <user_id>/…
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "own photos read"   on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
