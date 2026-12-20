-- Client edit 2026-12-20: "he tried adding some test meter to the hexing and try to remove it but there was no remove
-- option". Dara: "for hexing no need for a leavout button just. astaight delete button" → "Erase the record everywhere".
-- 1. The control room may erase installations too (as the office and admin already can, migration 20261216140000).
-- 2. A meter that was only in cancelled HEXING files (no result saved) can now be erased; its lines in those cancelled
--    files go with it. Still refused: a meter in a file in force or with a HEXING result, a ticket, a check, stock.
-- 3. The control room may remove the photos of erased records (only photos no record uses), like the office.
-- Mini form: Omed's delete uses the same function, so he can now also erase a meter that was only in cancelled files.
-- Nothing else he uses changes.

create or replace function private.delete_installation(p_id uuid, p_reason text)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  r public.installations; n integer; ph text[];
begin
  if not private.has_role('office', 'admin', 'control') then raise exception 'Not allowed.'; end if;
  p_reason := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  if length(p_reason) < 3 then raise exception 'Type why this record is deleted.'; end if;
  if length(p_reason) > 500 then raise exception 'The reason is too long.'; end if;
  select * into r from public.installations where id = p_id for update;
  if not found then raise exception 'Record not found.'; end if;
  if exists (select 1 from public.hexing_file_meters x join public.hexing_files f on f.id = x.file_id
             where x.installation_id = p_id and f.status <> 'cancelled')
     or exists (select 1 from public.hexing_results x where x.installation_id = p_id) then
    raise exception 'Cannot delete: the meter is in a HEXING file.';
  end if;
  if exists (select 1 from public.tickets x where x.installation_id = p_id)
     or exists (select 1 from public.meter_issues x where x.installation_id = p_id)
     or exists (select 1 from public.meter_comm_checks x where x.installation_id = p_id) then
    raise exception 'Cannot delete: the meter has a ticket or a communication check.';
  end if;
  if exists (select 1 from public.stock_moves x where x.installation_id = p_id)
     or exists (select 1 from public.stock_meters x where x.removed_installation = p_id) then
    raise exception 'Cannot delete: the meter is linked to a stock movement.';
  end if;
  select count(*) into n from public.encroachment_payments x where x.installation_id = p_id;
  select coalesce(array_agg(distinct p), '{}') into ph from (
    select unnest(array[r.photo_new, r.photo_old, r.photo_final, r.photo_seal_top, r.photo_seal_bottom, r.photo_coupon]) p
    union all
    select unnest(e.photos) from public.installation_events e where e.installation_id = p_id
  ) s where p is not null and p <> '';
  insert into public.installation_deletions (installation_id, task_id, new_serial, customer_account, customer_name, team, status,
    is_encroachment, payments_erased, submitted_at, reason, deleted_by)
  values (r.id, r.task_id, r.new_serial, r.customer_account, r.customer_name, r.team, r.status,
    r.is_encroachment, n, r.submitted_at, p_reason, (select auth.uid()));
  -- Its lines in cancelled HEXING files (checked above: only cancelled ones are left).
  delete from public.hexing_file_meters where installation_id = p_id;
  -- History, payments and their log go with the record (on delete cascade).
  delete from public.installations where id = p_id;
  return ph;
end;
$$;

create policy "photos delete when unused by control" on storage.objects
  for delete to authenticated
  using (bucket_id = 'installation-photos'
    and (select private.has_role('control'))
    and private.photo_unused(name));
