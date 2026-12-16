-- The manager's Records page (Dara 2026-12-17, "Yes as suggested"): the manager reads every installation and its
-- photos, read-only, like the viewer. Additive only: two new SELECT rules; nothing the mini form uses is changed
-- (its lists ask for the person's own records, or the office list, which only the office opens).
-- The history (installation_events) and profiles follow already: history reads what the installation rule allows,
-- and the manager already reads profiles.

create policy "installations read by manager" on public.installations
  for select to authenticated
  using ((select private.has_role('manager')));

create policy "photos read by manager" on storage.objects
  for select to authenticated
  using (bucket_id = 'installation-photos' and (select private.has_role('manager')));
