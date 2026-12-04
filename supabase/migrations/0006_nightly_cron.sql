-- Abruf-Geheimnis für die Import-Funktionen: wird in der DB erzeugt und liegt nur im Vault.
-- Die Edge Functions prüfen es über check_cron_secret() (nur service_role darf aufrufen).

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret')
where not exists (select 1 from vault.secrets where name = 'cron_secret');

create or replace function public.check_cron_secret(token text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'cron_secret' and decrypted_secret = token);
$$;
revoke execute on function public.check_cron_secret(text) from public, anon, authenticated;
grant execute on function public.check_cron_secret(text) to service_role;

-- Hilfsfunktion: Import-Funktion aufrufen (für Cron und manuelle Läufe im SQL-Editor)
create or replace function public.invoke_import(fn text, query text default '')
returns bigint
language sql volatile security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'https://gfylrkgmgsfvguymaqtu.supabase.co/functions/v1/' || fn || query,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'),
      'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$$;
revoke execute on function public.invoke_import(text, text) from public, anon, authenticated;

-- Nächtlicher Import der laufenden Saison (OpenLigaDB), 04:17 UTC
select cron.schedule('sync-openligadb-nightly', '17 4 * * *', $$ select public.invoke_import('sync-openligadb') $$);
