-- Regionalligen (IDs per sync-fixtures?discover=1 ermittelt)
insert into public.sync_competitions (api_league_id, name, level, kind) values
  (83, 'Regionalliga Bayern',  4, 'league'),
  (84, 'Regionalliga Nord',    4, 'league'),
  (85, 'Regionalliga Nordost', 4, 'league'),
  (86, 'Regionalliga Südwest', 4, 'league'),
  (87, 'Regionalliga West',    4, 'league')
on conflict do nothing;

-- Oberligen wären ebenfalls verfügbar (Ebene 5), standardmäßig aus:
-- 744 SH, 745 HH, 746 Mittelrhein, 747 Westfalen, 748 Niedersachsen, 749 Bremen, 750 Hessen,
-- 751 Niederrhein, 752 RLP/Saar, 753 BW, 754 NO-Nord, 755 NO-Süd, 938 Bayern Nord, 939 Bayern Süd
