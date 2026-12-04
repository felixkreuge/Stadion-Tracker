-- OpenLigaDB als kostenlose Quelle für die laufende Saison.
-- API-Football (api_id) bleibt für ältere Saisons; OpenLigaDB bekommt eigene ID-Spalten.

alter table public.matches add column oldb_id integer unique;
alter table public.clubs   add column oldb_id integer unique;
alter table public.grounds add column oldb_location_id integer unique;

alter table public.sync_competitions add column openligadb_shortcut text;

update public.sync_competitions s set openligadb_shortcut = v.shortcut
from (values
  (78,  'bl1'),
  (79,  'bl2'),
  (80,  'bl3'),
  (81,  'dfb'),
  (2,   'ucl'),
  (3,   'uel2026'),
  (848, 'uecl2026'),
  (84,  'rln'),
  (85,  'rlno')
  -- Regionalliga Bayern (83): in OpenLigaDB leer; West (87) und Südwest (86): nicht vorhanden → manuell
) as v(api_league_id, shortcut)
where s.api_league_id = v.api_league_id;

-- Heim-Ground je Verein (häufigster Ground bei Heimspielen) – Fallback, wenn OpenLigaDB kein Stadion liefert
create or replace view public.club_home_grounds
with (security_invoker = true) as
select home_name, mode() within group (order by ground_id) as ground_id, count(*) as home_matches
from public.matches
where ground_id is not null
group by home_name;

grant select on public.club_home_grounds to authenticated, service_role;
