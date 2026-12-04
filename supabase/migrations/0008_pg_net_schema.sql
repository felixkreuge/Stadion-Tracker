-- pg_net nicht im public-Schema (Supabase-Sicherheitshinweis 0014)
drop extension if exists pg_net;
create extension pg_net with schema extensions;
