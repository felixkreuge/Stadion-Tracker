-- Beim Gründen (insert … returning) existiert die Owner-Mitgliedschaft noch nicht (AFTER-Trigger),
-- daher darf der Gründer seinen Fanclub immer lesen. Der Gründer ist stets Owner und kann nicht austreten.
drop policy if exists "members read club" on public.fan_clubs;
create policy "members read club" on public.fan_clubs for select to authenticated
  using (created_by = (select auth.uid()) or public.fan_club_role(id) is not null);
