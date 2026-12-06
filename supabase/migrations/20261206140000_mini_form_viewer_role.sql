-- Client's request (2026-12-06): a view-only account for someone who copies the installation records into the
-- company's own system. Role 'viewer': reads every installation, its photos and the submitters' names; changes nothing.
-- Additive: one more allowed role and three read policies. The new app does not know this role (no access there).

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('supervisor', 'office', 'admin', 'planner', 'control', 'engineer', 'manager', 'viewer'));

create policy "installations read by viewer" on public.installations for select to authenticated
  using ((select private.has_role('viewer')));
create policy "viewer reads profiles" on public.profiles for select to authenticated
  using ((select private.has_role('viewer')));
create policy "photos read by viewer" on storage.objects for select to authenticated
  using (bucket_id = 'installation-photos' and (select private.has_role('viewer')));
