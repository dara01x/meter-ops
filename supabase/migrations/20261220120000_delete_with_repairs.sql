-- Client edit 2026-12-20: the client could not delete a test meter that had a ticket, issues and communication checks.
-- Dara: "what if this scenario really happens, how should the user be able to delete it" → "yes build it" and
-- "make sure to give the user a warning not to block it just a waring so he knows what he is doing".
-- So a meter can always be erased (office, control room, admin; reason required). What goes with it:
--   its tickets (with their history), issues and communication checks, open or closed;
--   its lines in HEXING files and HEXING's results for it (HEXING itself still has the meter);
--   the stock records keep their movements but lose the link to this meter.
-- The delete window shows these as warnings first (delete_preview). One log line, now with counts and the warnings.
-- Mini form: Omed's delete uses the same function, so it stops refusing too. Additive: 4 columns, 2 new functions.

alter table public.installation_deletions
  add column tickets_erased integer not null default 0,
  add column issues_erased integer not null default 0,
  add column checks_erased integer not null default 0,
  add column warnings text[] not null default '{}';

-- What the user should know before erasing a meter: hexing_live (in a HEXING file in force), hexing_result (HEXING
-- answered for it), open_repair (an open ticket or issue), stock (linked to stock records).
create or replace function private.delete_warnings(p_id uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select array_remove(array[
    case when exists (select 1 from public.hexing_file_meters x join public.hexing_files f on f.id = x.file_id
                      where x.installation_id = p_id and f.status <> 'cancelled') then 'hexing_live' end,
    case when exists (select 1 from public.hexing_results x where x.installation_id = p_id) then 'hexing_result' end,
    case when exists (select 1 from public.tickets x where x.installation_id = p_id and x.status <> 'closed')
           or exists (select 1 from public.meter_issues x where x.installation_id = p_id and x.closed_at is null) then 'open_repair' end,
    case when exists (select 1 from public.stock_moves x where x.installation_id = p_id)
           or exists (select 1 from public.stock_meters x where x.removed_installation = p_id) then 'stock' end
  ], null)
$$;
revoke execute on function private.delete_warnings(uuid) from public, anon, authenticated;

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

-- What erasing these meters would also erase, and the warnings, for the delete window.
create or replace function private.delete_preview(p_ids uuid[])
returns table (id uuid, task_id text, payments int, tickets int, issues int, checks int, warnings text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('office', 'admin', 'control') then raise exception 'Not allowed.'; end if;
  return query
    select i.id, i.task_id,
      (select count(*)::int from public.encroachment_payments x where x.installation_id = i.id),
      (select count(*)::int from public.tickets x where x.installation_id = i.id),
      (select count(*)::int from public.meter_issues x where x.installation_id = i.id),
      (select count(*)::int from public.meter_comm_checks x where x.installation_id = i.id),
      private.delete_warnings(i.id)
    from public.installations i where i.id = any (p_ids)
    order by i.task_id;
end $$;
revoke execute on function private.delete_preview(uuid[]) from public, anon;
grant execute on function private.delete_preview(uuid[]) to authenticated;
create or replace function public.delete_preview(p_ids uuid[])
returns table (id uuid, task_id text, payments int, tickets int, issues int, checks int, warnings text[])
language sql stable security invoker set search_path = '' as $$ select * from private.delete_preview(p_ids) $$;
revoke execute on function public.delete_preview(uuid[]) from public, anon;
grant execute on function public.delete_preview(uuid[]) to authenticated;
