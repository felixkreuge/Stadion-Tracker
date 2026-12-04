-- Fehlende Stadion-Koordinaten selbst setzen (GPS vor Ort oder Tipp auf die Karte).
-- Nur wenn noch keine Lage bekannt ist – vorhandene (exakte) Koordinaten werden nie überschrieben,
-- außer beim eigenen, selbst angelegten Ground.
create or replace function public.set_ground_location(p_id uuid, lat double precision, lng double precision)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  if lat not between -90 and 90 or lng not between -180 and 180 then raise exception 'Ungültige Koordinaten'; end if;
  update public.grounds
     set geom = extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography
   where id = p_id and (geom is null or created_by = auth.uid());
  return found;
end $$;
revoke execute on function public.set_ground_location(uuid, double precision, double precision) from public, anon;
grant execute on function public.set_ground_location(uuid, double precision, double precision) to authenticated;
