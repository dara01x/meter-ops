-- Phase 26: the ticket work steps, the control room check, closing and reopening (design docs/artifacts/phase-26-ticket-work.html,
-- approved 2026-12-12). Additive: the installations table and the mini form are untouched; the meter's technical issue
-- (phase 23) is closed with the ticket and a new one is recorded when a closed ticket is reopened. Nothing is deleted.
--   assigned → in_progress (start, the engineer) → repaired (what was fixed + 1-3 photos) → waiting_check (sent by the
--   engineer) → closed (fixed) or back to in_progress (not fixed, with the reason); closed → assigned (reopen, reason).

-- 1. The current round of work on the ticket (the history keeps every round).
alter table public.tickets
  add column started_at timestamptz,
  add column repaired_at timestamptz,
  add column repair_note text check (repair_note is null or length(repair_note) <= 500),
  add column repair_photos text[],
  add column sent_check_at timestamptz;
alter table public.ticket_events add column photos text[];

-- 2. Photos of a repair: a private store of their own. The engineer of the ticket (or the admin) uploads into the
--    ticket's folder while the work is going on; whoever reads tickets sees them. No overwrite, no delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ticket-photos', 'ticket-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function private.ticket_photo_upload_ok(p_folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_folder ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and exists (select 1 from public.tickets t
                where t.id = p_folder::uuid and t.status in ('in_progress', 'repaired')
                  and (t.engineer_id = (select auth.uid()) or private.has_role('admin')))
$$;
revoke execute on function private.ticket_photo_upload_ok(text) from public, anon;
grant execute on function private.ticket_photo_upload_ok(text) to authenticated;

create policy "ticket photos read" on storage.objects for select to authenticated
  using (bucket_id = 'ticket-photos' and (select private.has_role('control', 'admin', 'engineer', 'manager', 'office')));
create policy "ticket photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'ticket-photos' and private.ticket_photo_upload_ok((storage.foldername(name))[1]));

-- 3. Who may do the engineer's steps: the ticket's engineer, or the admin.
create or replace function private.ticket_for_engineer(p_ticket uuid)
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets;
begin
  select * into v_t from public.tickets where id = p_ticket for update;
  if not found then raise exception 'Ticket not found.'; end if;
  if not (coalesce(v_t.engineer_id = (select auth.uid()), false) and private.has_role('engineer')) and not private.has_role('admin') then
    raise exception 'Only the engineer of this ticket does this step.';
  end if;
  return v_t;
end $$;
revoke execute on function private.ticket_for_engineer(uuid) from public, anon, authenticated;

-- 4. Start work (assigned → in progress). Again on a started ticket: nothing changes.
create or replace function private.start_ticket(p_ticket uuid)
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets := private.ticket_for_engineer(p_ticket);
begin
  if v_t.status = 'in_progress' then return v_t; end if;
  if v_t.status <> 'assigned' then raise exception 'Only an assigned ticket can be started.'; end if;
  update public.tickets set status = 'in_progress', started_at = now() where id = p_ticket returning * into v_t;
  insert into public.ticket_events (ticket_id, kind, engineer_id, by_user) values (p_ticket, 'started', v_t.engineer_id, (select auth.uid()));
  return v_t;
end $$;

-- 5. Repair completed: what was fixed (required) and 1-3 photos already uploaded to the ticket's folder.
--    While "repair completed" (not yet sent) it can be saved again, for example with another photo.
create or replace function private.repair_ticket(p_ticket uuid, p_note text, p_photos text[])
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets := private.ticket_for_engineer(p_ticket); v_note text := btrim(coalesce(p_note, '')); v text;
begin
  if v_t.status not in ('in_progress', 'repaired') then raise exception 'Start the work first.'; end if;
  if v_note = '' then raise exception 'Write what you fixed.'; end if;
  if length(v_note) > 500 then raise exception 'The text is too long (500 letters at most).'; end if;
  if coalesce(cardinality(p_photos), 0) < 1 then raise exception 'Add at least one photo after the repair.'; end if;
  if cardinality(p_photos) > 3 then raise exception 'Three photos at most.'; end if;
  foreach v in array p_photos loop
    if v is null or split_part(v, '/', 1) <> p_ticket::text
       or not exists (select 1 from storage.objects o where o.bucket_id = 'ticket-photos' and o.name = v) then
      raise exception 'A photo was not uploaded. Try again.';
    end if;
  end loop;
  update public.tickets set status = 'repaired', repaired_at = now(), repair_note = v_note, repair_photos = p_photos
  where id = p_ticket returning * into v_t;
  insert into public.ticket_events (ticket_id, kind, engineer_id, note, photos, by_user)
  values (p_ticket, 'repaired', v_t.engineer_id, v_note, p_photos, (select auth.uid()));
  return v_t;
end $$;

-- 6. Back to "in progress" before sending (logged as work started again).
create or replace function private.unrepair_ticket(p_ticket uuid)
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets := private.ticket_for_engineer(p_ticket);
begin
  if v_t.status = 'in_progress' then return v_t; end if;
  if v_t.status <> 'repaired' then raise exception 'This ticket was already sent for the check.'; end if;
  update public.tickets set status = 'in_progress', repaired_at = null where id = p_ticket returning * into v_t;
  insert into public.ticket_events (ticket_id, kind, engineer_id, note, by_user) values (p_ticket, 'started', v_t.engineer_id, 'back', (select auth.uid()));
  return v_t;
end $$;

-- 7. Send for the control room check (repair completed → waiting for the check).
create or replace function private.send_ticket_check(p_ticket uuid)
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets := private.ticket_for_engineer(p_ticket);
begin
  if v_t.status = 'waiting_check' then return v_t; end if;
  if v_t.status <> 'repaired' then raise exception 'Mark the repair completed first.'; end if;
  update public.tickets set status = 'waiting_check', sent_check_at = now() where id = p_ticket returning * into v_t;
  insert into public.ticket_events (ticket_id, kind, engineer_id, by_user) values (p_ticket, 'sent_check', v_t.engineer_id, (select auth.uid()));
  return v_t;
end $$;

-- 8. The control room's check. Fixed: the ticket and the meter's technical issue close, with the note.
--    Not fixed: back to "in progress" with the same engineer and the reason.
create or replace function private.check_ticket(p_ticket uuid, p_ok boolean, p_note text)
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets; v_note text := btrim(coalesce(p_note, ''));
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room checks tickets.'; end if;
  if p_ok is null then raise exception 'Choose fixed or not fixed.'; end if;
  select * into v_t from public.tickets where id = p_ticket for update;
  if not found then raise exception 'Ticket not found.'; end if;
  if v_t.status <> 'waiting_check' then raise exception 'This ticket is not waiting for the check.'; end if;
  if v_note = '' then raise exception '%', case when p_ok then 'Write a short note to close.' else 'Write why it is not fixed.' end; end if;
  if length(v_note) > 500 then raise exception 'The text is too long (500 letters at most).'; end if;
  if p_ok then
    update public.tickets set status = 'closed', closed_by = (select auth.uid()), closed_at = now() where id = p_ticket returning * into v_t;
    insert into public.ticket_events (ticket_id, kind, engineer_id, by_user) values (p_ticket, 'checked_ok', v_t.engineer_id, (select auth.uid()));
    insert into public.ticket_events (ticket_id, kind, engineer_id, note, by_user) values (p_ticket, 'closed', v_t.engineer_id, v_note, (select auth.uid()));
    update public.meter_issues set closed_by = (select auth.uid()), closed_at = now(), close_note = left(v_t.code || ': ' || v_note, 300)
    where id = v_t.issue_id and closed_at is null;
  else
    update public.tickets set status = 'in_progress', repaired_at = null, sent_check_at = null where id = p_ticket returning * into v_t;
    insert into public.ticket_events (ticket_id, kind, engineer_id, note, by_user) values (p_ticket, 'checked_bad', v_t.engineer_id, v_note, (select auth.uid()));
  end if;
  return v_t;
end $$;

-- 9. Reopen a closed ticket (control room, admin): a reason and an active engineer. The meter's open technical issue is
--    used, or a new one is recorded with the same reason. One ticket not closed per meter.
create or replace function private.reopen_ticket(p_ticket uuid, p_reason text, p_engineer uuid)
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets; v_reason text := btrim(coalesce(p_reason, '')); v_issue bigint; v_code text; v_old public.meter_issues;
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room reopens tickets.'; end if;
  select * into v_t from public.tickets where id = p_ticket for update;
  if not found then raise exception 'Ticket not found.'; end if;
  if v_t.status <> 'closed' then raise exception 'Only a closed ticket can be reopened.'; end if;
  if v_reason = '' then raise exception 'Write why the ticket is reopened.'; end if;
  if length(v_reason) > 500 then raise exception 'The text is too long (500 letters at most).'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_engineer and p.role = 'engineer' and p.active) then
    raise exception 'Choose an active technical engineer.';
  end if;
  perform pg_advisory_xact_lock(hashtext('ticket:' || v_t.installation_id::text));
  select t.code into v_code from public.tickets t where t.installation_id = v_t.installation_id and t.status <> 'closed';
  if found then raise exception 'This meter already has an open ticket: %.', v_code; end if;
  select x.id into v_issue from public.meter_issues x where x.installation_id = v_t.installation_id and x.closed_at is null;
  if v_issue is not null and exists (select 1 from public.tickets t where t.issue_id = v_issue) then
    raise exception 'The meter''s open issue already has a ticket.';
  end if;
  if v_issue is null then
    select * into v_old from public.meter_issues where id = v_t.issue_id;
    insert into public.meter_issues (installation_id, reason, note, opened_by)
    values (v_t.installation_id, v_old.reason, left(v_t.code || ': ' || v_reason, 300), (select auth.uid())) returning id into v_issue;
  end if;
  update public.tickets set status = 'assigned', issue_id = v_issue, engineer_id = p_engineer, assigned_by = (select auth.uid()), assigned_at = now(),
    closed_by = null, closed_at = null, started_at = null, repaired_at = null, repair_note = null, repair_photos = null, sent_check_at = null
  where id = p_ticket returning * into v_t;
  insert into public.ticket_events (ticket_id, kind, note, by_user) values (p_ticket, 'reopened', v_reason, (select auth.uid()));
  insert into public.ticket_events (ticket_id, kind, engineer_id, by_user) values (p_ticket, 'assigned', p_engineer, (select auth.uid()));
  return v_t;
end $$;

-- Who may call: everyone signed in reaches the private function through its public wrapper; each function checks the role.
revoke execute on function private.start_ticket(uuid) from public, anon;
grant execute on function private.start_ticket(uuid) to authenticated;
create or replace function public.start_ticket(p_ticket uuid)
returns public.tickets language sql security invoker set search_path = '' as $$ select * from private.start_ticket(p_ticket) $$;
revoke execute on function public.start_ticket(uuid) from public, anon;
grant execute on function public.start_ticket(uuid) to authenticated;
revoke execute on function private.repair_ticket(uuid, text, text[]) from public, anon;
grant execute on function private.repair_ticket(uuid, text, text[]) to authenticated;
create or replace function public.repair_ticket(p_ticket uuid, p_note text, p_photos text[])
returns public.tickets language sql security invoker set search_path = '' as $$ select * from private.repair_ticket(p_ticket, p_note, p_photos) $$;
revoke execute on function public.repair_ticket(uuid, text, text[]) from public, anon;
grant execute on function public.repair_ticket(uuid, text, text[]) to authenticated;
revoke execute on function private.unrepair_ticket(uuid) from public, anon;
grant execute on function private.unrepair_ticket(uuid) to authenticated;
create or replace function public.unrepair_ticket(p_ticket uuid)
returns public.tickets language sql security invoker set search_path = '' as $$ select * from private.unrepair_ticket(p_ticket) $$;
revoke execute on function public.unrepair_ticket(uuid) from public, anon;
grant execute on function public.unrepair_ticket(uuid) to authenticated;
revoke execute on function private.send_ticket_check(uuid) from public, anon;
grant execute on function private.send_ticket_check(uuid) to authenticated;
create or replace function public.send_ticket_check(p_ticket uuid)
returns public.tickets language sql security invoker set search_path = '' as $$ select * from private.send_ticket_check(p_ticket) $$;
revoke execute on function public.send_ticket_check(uuid) from public, anon;
grant execute on function public.send_ticket_check(uuid) to authenticated;
revoke execute on function private.check_ticket(uuid, boolean, text) from public, anon;
grant execute on function private.check_ticket(uuid, boolean, text) to authenticated;
create or replace function public.check_ticket(p_ticket uuid, p_ok boolean, p_note text)
returns public.tickets language sql security invoker set search_path = '' as $$ select * from private.check_ticket(p_ticket, p_ok, p_note) $$;
revoke execute on function public.check_ticket(uuid, boolean, text) from public, anon;
grant execute on function public.check_ticket(uuid, boolean, text) to authenticated;
revoke execute on function private.reopen_ticket(uuid, text, uuid) from public, anon;
grant execute on function private.reopen_ticket(uuid, text, uuid) to authenticated;
create or replace function public.reopen_ticket(p_ticket uuid, p_reason text, p_engineer uuid)
returns public.tickets language sql security invoker set search_path = '' as $$ select * from private.reopen_ticket(p_ticket, p_reason, p_engineer) $$;
revoke execute on function public.reopen_ticket(uuid, text, uuid) from public, anon;
grant execute on function public.reopen_ticket(uuid, text, uuid) to authenticated;

-- 10. Moving a ticket to another engineer is also allowed while in progress (with a reason); the new engineer starts again.
create or replace function private.assign_ticket(p_ticket uuid, p_engineer uuid, p_reason text)
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room assigns tickets.'; end if;
  select * into v_t from public.tickets where id = p_ticket for update;
  if not found then raise exception 'Ticket not found.'; end if;
  if v_t.status not in ('open', 'assigned', 'in_progress') then raise exception 'This ticket can no longer be assigned here.'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_engineer and p.role = 'engineer' and p.active) then
    raise exception 'Choose an active technical engineer.';
  end if;
  if v_t.engineer_id = p_engineer then return v_t; end if;
  if v_t.engineer_id is not null and v_reason is null then raise exception 'Write why the ticket moves to another engineer.'; end if;
  if length(v_reason) > 500 then raise exception 'The text is too long (500 letters at most).'; end if;
  update public.tickets set engineer_id = p_engineer, status = 'assigned', assigned_by = (select auth.uid()), assigned_at = now(), started_at = null
  where id = p_ticket returning * into v_t;
  insert into public.ticket_events (ticket_id, kind, engineer_id, note, by_user)
  values (p_ticket, case when v_reason is null then 'assigned' else 'reassigned' end, p_engineer, v_reason, (select auth.uid()));
  return v_t;
end $$;

-- 11. The list gains the round of work, who closed, and the meter's communication now (latest check not undone).
drop function public.tickets_list();
drop function private.tickets_list();
create function private.tickets_list()
returns table (id uuid, code text, installation_id uuid, task_id text, customer_name text, customer_account text, new_serial text,
               team text, feeder text, area text, latitude double precision, longitude double precision,
               issue_id bigint, issue_reason text, issue_note text, priority text, need text, status text,
               engineer_id uuid, engineer_name text, assigned_at timestamptz, opened_by uuid, opened_at timestamptz,
               closed_at timestamptz, updated_at timestamptz, started_at timestamptz, repaired_at timestamptz, repair_note text,
               repair_photos text[], sent_check_at timestamptz, closed_by uuid, comm boolean, comm_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'engineer', 'manager', 'office') then raise exception 'Not allowed.'; end if;
  return query
    select t.id, t.code, t.installation_id, i.task_id, i.customer_name, i.customer_account, i.new_serial, i.team, i.feeder, i.area,
      i.latitude, i.longitude, t.issue_id, x.reason, x.note, t.priority, t.need, t.status, t.engineer_id, p.full_name,
      t.assigned_at, t.opened_by, t.opened_at, t.closed_at,
      (select max(e.at) from public.ticket_events e where e.ticket_id = t.id),
      t.started_at, t.repaired_at, t.repair_note, t.repair_photos, t.sent_check_at, t.closed_by, c.communicating, c.made_at
    from public.tickets t
    join public.installations i on i.id = t.installation_id
    join public.meter_issues x on x.id = t.issue_id
    left join public.profiles p on p.id = t.engineer_id
    left join private.meter_comm_live() c on c.installation_id = t.installation_id
    order by (t.status = 'closed'), (t.priority = 'urgent') desc, t.opened_at, t.code;
end $$;
revoke execute on function private.tickets_list() from public, anon;
grant execute on function private.tickets_list() to authenticated;
create function public.tickets_list()
returns table (id uuid, code text, installation_id uuid, task_id text, customer_name text, customer_account text, new_serial text,
               team text, feeder text, area text, latitude double precision, longitude double precision,
               issue_id bigint, issue_reason text, issue_note text, priority text, need text, status text,
               engineer_id uuid, engineer_name text, assigned_at timestamptz, opened_by uuid, opened_at timestamptz,
               closed_at timestamptz, updated_at timestamptz, started_at timestamptz, repaired_at timestamptz, repair_note text,
               repair_photos text[], sent_check_at timestamptz, closed_by uuid, comm boolean, comm_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.tickets_list() $$;
revoke execute on function public.tickets_list() from public, anon;
grant execute on function public.tickets_list() to authenticated;

-- 12. The history shows the photos of each step too.
create or replace function private.ticket_history(p_id uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'engineer', 'manager', 'office') then raise exception 'Not allowed.'; end if;
  return coalesce((select json_agg(json_build_object('kind', e.kind, 'engineer', e.engineer_id, 'note', e.note, 'photos', e.photos,
                                                     'by', e.by_user, 'at', e.at) order by e.at desc, e.id desc)
                   from public.ticket_events e where e.ticket_id = p_id), '[]'::json);
end $$;
