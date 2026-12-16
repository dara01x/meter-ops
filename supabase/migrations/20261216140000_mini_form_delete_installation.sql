-- Client's request (2026-12-16): the office reviewer (Omed) may erase an installation for good, with a reason.
-- Dara's choices: erase forever (record, history, payments, photos), any record, reason required.
-- Kept: one line per delete in installation_deletions (admin reads it). Refused when the meter is used further down the chain
-- (HEXING, tickets, issues, communication checks, stock). Additive: a new table, a new function and a new storage rule.

-- 1. The delete log: who erased which record, when and why. Admin reads it; nobody writes to it directly.
create table public.installation_deletions (
  id bigint generated always as identity primary key,
  installation_id uuid not null,
  task_id text,
  new_serial text,
  customer_account text,
  customer_name text,
  team text,
  status text,
  is_encroachment boolean not null default false,
  payments_erased integer not null default 0,
  submitted_at timestamptz,
  reason text not null,
  deleted_by uuid references public.profiles (id) on delete set null,
  deleted_at timestamptz not null default now()
);
comment on table public.installation_deletions is 'One line per installation erased by the office or admin (the record itself is gone).';
alter table public.installation_deletions enable row level security;
create policy "installation deletions read by admin" on public.installation_deletions
  for select to authenticated using ((select private.has_role('admin')));
grant select on public.installation_deletions to authenticated;

-- 2. Erase one installation. Returns its photo paths so the app can remove the files afterwards.
create or replace function private.delete_installation(p_id uuid, p_reason text)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  r public.installations; n integer; ph text[];
begin
  if not private.has_role('office', 'admin') then raise exception 'Not allowed.'; end if;
  p_reason := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  if length(p_reason) < 3 then raise exception 'Type why this record is deleted.'; end if;
  if length(p_reason) > 500 then raise exception 'The reason is too long.'; end if;
  select * into r from public.installations where id = p_id for update;
  if not found then raise exception 'Record not found.'; end if;
  if exists (select 1 from public.hexing_file_meters x where x.installation_id = p_id)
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
  -- History, payments and their log go with the record (on delete cascade).
  delete from public.installations where id = p_id;
  return ph;
end;
$$;
revoke execute on function private.delete_installation(uuid, text) from public, anon;
grant execute on function private.delete_installation(uuid, text) to authenticated;

create or replace function public.delete_installation(p_id uuid, p_reason text)
returns text[] language sql set search_path = '' as $$
  select private.delete_installation(p_id, p_reason)
$$;
revoke execute on function public.delete_installation(uuid, text) from public, anon;
grant execute on function public.delete_installation(uuid, text) to authenticated;

-- 3. Office and admin may remove installation photos, but only once no record or history line points to them.
create or replace function private.photo_unused(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.installations i
    where p_name in (i.photo_new, i.photo_old, i.photo_final, i.photo_seal_top, i.photo_seal_bottom, i.photo_coupon)
  ) and not exists (
    select 1 from public.installation_events e where p_name = any (e.photos)
  )
$$;
revoke execute on function private.photo_unused(text) from public, anon;
grant execute on function private.photo_unused(text) to authenticated;

create policy "photos delete when unused by office" on storage.objects
  for delete to authenticated
  using (bucket_id = 'installation-photos'
    and (select private.has_role('office', 'admin'))
    and private.photo_unused(name));
