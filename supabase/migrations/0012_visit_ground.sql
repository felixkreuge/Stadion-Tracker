-- Eigenes Stadion pro Besuch (z. B. wenn ein historisches Spiel woanders stattfand)
alter table public.visits add column ground_id uuid references public.grounds (id);

-- Stadionsuche nach Name/Ort
create index if not exists grounds_name_idx on public.grounds (lower(name));
