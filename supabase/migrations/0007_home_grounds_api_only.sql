-- Heim-Grounds nur aus API-Football-Spielen ableiten (dort kommt das Stadion von der Quelle),
-- sonst würden abgeleitete OpenLigaDB-Zuordnungen sich selbst bestätigen.
create or replace view public.club_home_grounds
with (security_invoker = true) as
select home_name, mode() within group (order by ground_id) as ground_id, count(*) as home_matches
from public.matches
where ground_id is not null and api_id is not null
group by home_name;
