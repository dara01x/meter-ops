-- Client edit 2026-12-26 (Omed, the office reviewer; design approved by Dara, both apps): change a photo on a record.
-- The reviewer and the admin replace a photo, add a missing one, or delete one. The old photo is not erased: the record's
-- history (installation_events.changes, written by the existing trigger) keeps the old and the new path.
-- The new meter and house photos can only be replaced: every record has those two. The record keeps its status.
-- Additive: nothing the mini form uses today changes.

-- The photo paths inside one history line's changes ({"photo_new": ["old path", "new path"], ...}).
create function private.changed_photos(p_changes jsonb)
returns setof text language sql immutable set search_path = '' as $$
  select v.path from jsonb_each(coalesce(p_changes, '{}'::jsonb)) c, jsonb_array_elements_text(case when jsonb_typeof(c.value) = 'array' then c.value else '[]'::jsonb end) v(path)
  where c.key like 'photo\_%' and v.path is not null
$$;
revoke execute on function private.changed_photos(jsonb) from public, anon, authenticated;

create function private.change_installation_photo(p_id uuid, p_photo text, p_from text, p_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.installations; cur text;
begin
  if not private.has_role('office', 'admin') then raise exception 'Not allowed.'; end if;
  if p_photo is null or p_photo not in ('old', 'new', 'final', 'seal_bottom', 'seal_top', 'coupon') then raise exception 'Unknown photo.'; end if;
  p_from := nullif(p_from, ''); p_path := nullif(p_path, '');
  select * into r from public.installations where id = p_id for update;
  if not found then raise exception 'Record not found.'; end if;
  cur := case p_photo when 'old' then r.photo_old when 'new' then r.photo_new when 'final' then r.photo_final
    when 'seal_bottom' then r.photo_seal_bottom when 'seal_top' then r.photo_seal_top else r.photo_coupon end;
  -- p_from = the photo the user was looking at: a photo changed meanwhile by someone else is not overwritten unseen.
  if cur is distinct from p_from then raise exception 'This photo was changed meanwhile. Open the record again.'; end if;
  if p_path is null then
    if p_photo in ('new', 'final') then raise exception 'This photo can only be replaced.'; end if;
    if cur is null then raise exception 'There is no photo to delete.'; end if;
  else
    if split_part(p_path, '/', 1) <> (select auth.uid())::text then raise exception 'The photo is not in your folder.'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'installation-photos' and o.name = p_path) then
      raise exception 'The photo did not arrive. Send again.';
    end if;
    if not private.photo_unused(p_path) then raise exception 'This photo is already used.'; end if;
  end if;
  update public.installations set
    photo_old = case when p_photo = 'old' then p_path else photo_old end,
    photo_new = case when p_photo = 'new' then p_path else photo_new end,
    photo_final = case when p_photo = 'final' then p_path else photo_final end,
    photo_seal_bottom = case when p_photo = 'seal_bottom' then p_path else photo_seal_bottom end,
    photo_seal_top = case when p_photo = 'seal_top' then p_path else photo_seal_top end,
    photo_coupon = case when p_photo = 'coupon' then p_path else photo_coupon end
  where id = p_id;
end;
$$;
revoke execute on function private.change_installation_photo(uuid, text, text, text) from public, anon;
grant execute on function private.change_installation_photo(uuid, text, text, text) to authenticated;
create function public.change_installation_photo(p_id uuid, p_photo text, p_from text, p_path text default null) returns void
  language sql security invoker set search_path = '' as $$ select private.change_installation_photo(p_id, p_photo, p_from, p_path) $$;
revoke execute on function public.change_installation_photo(uuid, text, text, text) from public, anon;
grant execute on function public.change_installation_photo(uuid, text, text, text) to authenticated;

-- A photo kept only in the history counts as used, so its file cannot be removed while the record exists.
create or replace function private.photo_unused(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.installations i
    where p_name in (i.photo_new, i.photo_old, i.photo_final, i.photo_seal_top, i.photo_seal_bottom, i.photo_coupon)
  ) and not exists (
    select 1 from public.installation_events e where p_name = any (e.photos)
  ) and not exists (
    select 1 from public.installation_events e, private.changed_photos(e.changes) x(p) where e.changes is not null and x.p = p_name
  )
$$;

-- A photo the reviewer put is in the reviewer's folder: the supervisor who sent the record can open it too.
create policy "photos of own records read by supervisor" on storage.objects for select to authenticated
  using (bucket_id = 'installation-photos' and exists (
    select 1 from public.installations i where i.submitted_by = (select auth.uid())
      and objects.name in (i.photo_new, i.photo_old, i.photo_final, i.photo_seal_top, i.photo_seal_bottom, i.photo_coupon)));

-- Erasing a whole record also gives back the replaced photos' paths, so their files go too. Otherwise unchanged.
create or replace function private.delete_installation(p_id uuid, p_reason text)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  r public.installations; n integer; nt integer; ni integer; nc integer; ph text[];
begin
  if not private.has_role('office', 'admin', 'control') then raise exception 'Not allowed.'; end if;
  p_reason := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  if length(p_reason) < 3 then raise exception 'Type why this record is deleted.'; end if;
  if length(p_reason) > 500 then raise exception 'The reason is too long.'; end if;
  select * into r from public.installations where id = p_id for update;
  if not found then raise exception 'Record not found.'; end if;
  select count(*) into n from public.encroachment_payments x where x.installation_id = p_id;
  select count(*) into nt from public.tickets x where x.installation_id = p_id;
  select count(*) into ni from public.meter_issues x where x.installation_id = p_id;
  select count(*) into nc from public.meter_comm_checks x where x.installation_id = p_id;
  select coalesce(array_agg(distinct p), '{}') into ph from (
    select unnest(array[r.photo_new, r.photo_old, r.photo_final, r.photo_seal_top, r.photo_seal_bottom, r.photo_coupon]) p
    union all
    select unnest(e.photos) from public.installation_events e where e.installation_id = p_id
    union all
    select x.p from public.installation_events e, private.changed_photos(e.changes) x(p) where e.installation_id = p_id
  ) s where p is not null and p <> '';
  insert into public.installation_deletions (installation_id, task_id, new_serial, customer_account, customer_name, team, status,
    is_encroachment, payments_erased, tickets_erased, issues_erased, checks_erased, warnings, submitted_at, reason, deleted_by)
  values (r.id, r.task_id, r.new_serial, r.customer_account, r.customer_name, r.team, r.status,
    r.is_encroachment, n, nt, ni, nc, private.delete_warnings(p_id), r.submitted_at, p_reason, (select auth.uid()));
  -- Repairs and checks (ticket history first), HEXING lines and results, stock links.
  delete from public.ticket_events where ticket_id in (select id from public.tickets where installation_id = p_id);
  delete from public.tickets where installation_id = p_id;
  delete from public.meter_issues where installation_id = p_id;
  delete from public.meter_comm_checks where installation_id = p_id;
  delete from public.hexing_results where installation_id = p_id;
  delete from public.hexing_file_meters where installation_id = p_id;
  update public.stock_moves set installation_id = null where installation_id = p_id;
  update public.stock_meters set removed_installation = null where removed_installation = p_id;
  -- History, payments and their log go with the record (on delete cascade).
  delete from public.installations where id = p_id;
  return ph;
end;
$$;
