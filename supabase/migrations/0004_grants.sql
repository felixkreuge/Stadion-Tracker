-- Explizite Rechte (neue Supabase-Projekte vergeben keine Standard-Grants an die API-Rollen).
-- Was ein Nutzer konkret darf, regeln weiterhin die RLS-Policies.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to service_role;

grant select on public.grounds, public.ground_names, public.clubs, public.club_grounds,
  public.competitions, public.matches, public.sync_competitions to authenticated;
grant insert, update on public.grounds, public.matches to authenticated;
grant insert on public.clubs to authenticated;
grant select, insert, update, delete on public.visits, public.visit_photos, public.hopping_rules to authenticated;

grant execute on function public.grounds_nearby(double precision, double precision, integer) to authenticated;
grant execute on function public.add_ground(uuid, text, text, text, double precision, double precision) to authenticated;
revoke execute on function public.grounds_nearby(double precision, double precision, integer) from anon, public;
revoke execute on function public.add_ground(uuid, text, text, text, double precision, double precision) from anon, public;
