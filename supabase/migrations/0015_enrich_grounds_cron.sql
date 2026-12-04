-- Stadion-Anreicherung (Koordinaten + Fotos) regelmäßig in kleinen Portionen,
-- weil Wikidata die geteilte Supabase-IP drosselt. Neue Grounds werden so automatisch nachgezogen;
-- ist alles angereichert, ist der Aufruf ein billiger Leerlauf.
select cron.schedule('enrich-grounds', '*/5 * * * *', $$select public.invoke_import('enrich-grounds', '?limit=15')$$);
