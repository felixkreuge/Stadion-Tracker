-- Nächtlicher Import der laufenden Saison (OpenLigaDB), 04:17 UTC.
-- Voraussetzung (einmalig, NICHT im Repo):
--   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');

select cron.schedule(
  'sync-openligadb-nightly',
  '17 4 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/sync-openligadb',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'),
      'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);
