-- Spielpläne, Vereine und Grounds sind öffentliche Daten: auch ohne Login lesbar.
-- Besuche, Fotos und Regeln bleiben privat (nur authenticated + eigene Zeilen).
grant usage on schema public to anon;
grant select on public.grounds, public.ground_names, public.clubs, public.club_grounds,
  public.competitions, public.matches to anon;

create policy "anon read grounds"       on public.grounds       for select to anon using (true);
create policy "anon read ground names"  on public.ground_names  for select to anon using (true);
create policy "anon read clubs"         on public.clubs         for select to anon using (true);
create policy "anon read club grounds"  on public.club_grounds  for select to anon using (true);
create policy "anon read competitions"  on public.competitions  for select to anon using (true);
create policy "anon read matches"       on public.matches       for select to anon using (true);

grant execute on function public.grounds_nearby(double precision, double precision, integer) to anon;
