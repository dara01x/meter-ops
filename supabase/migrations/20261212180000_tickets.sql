-- Phase 25: technical tickets, open and assign (design docs/artifacts/phase-25-tickets.html, approved 2026-12-12).
-- Additive for the mini form: installations and the mini form are only read. A ticket comes from a meter's technical
-- issue (phase 23) and is assigned to a technical engineer. The contract's six statuses are kept from now on; the work
-- steps after "assigned" (in progress, repair completed, control room check, closed, reopened) are phase 26.
-- Nothing is deleted: every step is an event.

create sequence if not exists private.ticket_seq;

-- 1. Tickets: one per technical issue; one ticket not closed per meter.
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  installation_id uuid not null references public.installations(id),
  issue_id bigint not null unique references public.meter_issues(id),
  priority text not null default 'normal' check (priority in ('normal', 'urgent')),
  need text check (need is null or length(need) <= 500),
  status text not null default 'open'
    check (status in ('open', 'assigned', 'in_progress', 'repaired', 'waiting_check', 'closed')),
  engineer_id uuid references auth.users(id) on delete set null,
  assigned_by uuid references auth.users(id) on delete set null,
  assigned_at timestamptz,
  opened_by uuid references auth.users(id) on delete set null,
  opened_at timestamptz not null default now(),
  closed_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz,
  client_id uuid not null unique
);
create unique index tickets_one_open_per_meter on public.tickets (installation_id) where status <> 'closed';
create index tickets_engineer_idx on public.tickets (engineer_id);
create index tickets_assigned_by_idx on public.tickets (assigned_by);
create index tickets_opened_by_idx on public.tickets (opened_by);
create index tickets_closed_by_idx on public.tickets (closed_by);

-- 2. Every step of a ticket (the kinds of phase 26 are listed now, so this table stays as it is).
create table public.ticket_events (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.tickets(id),
  kind text not null check (kind in ('opened', 'assigned', 'reassigned', 'started', 'repaired', 'sent_check',
                                     'checked_ok', 'checked_bad', 'closed', 'reopened')),
  engineer_id uuid references auth.users(id) on delete set null,
  note text check (note is null or length(note) <= 500),
  by_user uuid references auth.users(id) on delete set null,
  at timestamptz not null default now()
);
create index ticket_events_ticket_idx on public.ticket_events (ticket_id, at);
create index ticket_events_engineer_idx on public.ticket_events (engineer_id);
create index ticket_events_by_idx on public.ticket_events (by_user);

alter table public.tickets enable row level security;
alter table public.ticket_events enable row level security;
revoke all on public.tickets, public.ticket_events from anon, authenticated;
grant select on public.tickets, public.ticket_events to authenticated;
create policy "tickets read" on public.tickets for select to authenticated
  using ((select private.has_role('control', 'admin', 'engineer', 'manager', 'office')));
create policy "ticket events read" on public.ticket_events for select to authenticated
  using ((select private.has_role('control', 'admin', 'engineer', 'manager', 'office')));

-- 3. Active engineers with how many tickets each has that are not closed (to share the work).
create or replace function private.ticket_engineers()
returns table (id uuid, full_name text, open_count integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'engineer', 'manager', 'office') then raise exception 'Not allowed.'; end if;
  return query
    select p.id, p.full_name, (select count(*)::int from public.tickets t where t.engineer_id = p.id and t.status <> 'closed')
    from public.profiles p where p.role = 'engineer' and p.active
    order by p.full_name;
end $$;
revoke execute on function private.ticket_engineers() from public, anon;
grant execute on function private.ticket_engineers() to authenticated;
create or replace function public.ticket_engineers()
returns table (id uuid, full_name text, open_count integer)
language sql stable security invoker set search_path = '' as $$ select * from private.ticket_engineers() $$;
revoke execute on function public.ticket_engineers() from public, anon;
grant execute on function public.ticket_engineers() to authenticated;

-- 4. Open a ticket from a meter. Uses the meter's open technical issue, or records one with p_reason.
-- The same client id twice gives the same ticket. With an engineer it starts "assigned".
create or replace function private.open_ticket(p_installation uuid, p_reason text, p_priority text, p_need text,
                                               p_engineer uuid, p_client uuid)
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets; v_issue bigint; v_need text := nullif(btrim(coalesce(p_need, '')), ''); v_code text;
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room opens tickets.'; end if;
  if p_client is null then raise exception 'Missing request id.'; end if;
  select * into v_t from public.tickets where client_id = p_client;
  if found then return v_t; end if;
  if coalesce(p_priority, '') not in ('normal', 'urgent') then raise exception 'Choose the priority.'; end if;
  if length(v_need) > 500 then raise exception 'The text is too long (500 letters at most).'; end if;
  perform pg_advisory_xact_lock(hashtext('ticket:' || p_installation::text));
  if not exists (select 1 from public.installations i where i.id = p_installation and i.status = 'approved') then
    raise exception 'Only an accepted meter can get a ticket.';
  end if;
  select t.code into v_code from public.tickets t where t.installation_id = p_installation and t.status <> 'closed';
  if found then raise exception 'This meter already has an open ticket: %.', v_code; end if;
  if p_engineer is not null and not exists (select 1 from public.profiles p where p.id = p_engineer and p.role = 'engineer' and p.active) then
    raise exception 'Choose an active technical engineer.';
  end if;
  select x.id into v_issue from public.meter_issues x where x.installation_id = p_installation and x.closed_at is null;
  if v_issue is null then
    if coalesce(p_reason, '') not in ('no_comm', 'wrong_reading', 'damaged', 'wiring', 'broken_seal', 'other') then
      raise exception 'Choose the reason.';
    end if;
    if p_reason = 'other' and v_need is null then raise exception 'Write what the problem is.'; end if;
    insert into public.meter_issues (installation_id, reason, note, opened_by, client_id)
    values (p_installation, p_reason, left(v_need, 300), (select auth.uid()), p_client) returning id into v_issue;
  end if;
  insert into public.tickets (code, installation_id, issue_id, priority, need, status, engineer_id, assigned_by, assigned_at, opened_by, client_id)
  values ('TK-' || lpad(nextval('private.ticket_seq')::text, 4, '0'), p_installation, v_issue, p_priority, v_need,
          case when p_engineer is null then 'open' else 'assigned' end, p_engineer,
          case when p_engineer is not null then (select auth.uid()) end, case when p_engineer is not null then now() end,
          (select auth.uid()), p_client)
  returning * into v_t;
  insert into public.ticket_events (ticket_id, kind, note, by_user) values (v_t.id, 'opened', v_need, (select auth.uid()));
  if p_engineer is not null then
    insert into public.ticket_events (ticket_id, kind, engineer_id, by_user) values (v_t.id, 'assigned', p_engineer, (select auth.uid()));
  end if;
  return v_t;
end $$;
revoke execute on function private.open_ticket(uuid, text, text, text, uuid, uuid) from public, anon;
grant execute on function private.open_ticket(uuid, text, text, text, uuid, uuid) to authenticated;
create or replace function public.open_ticket(p_installation uuid, p_reason text, p_priority text, p_need text,
                                              p_engineer uuid, p_client uuid)
returns public.tickets language sql security invoker set search_path = '' as $$
  select * from private.open_ticket(p_installation, p_reason, p_priority, p_need, p_engineer, p_client) $$;
revoke execute on function public.open_ticket(uuid, text, text, text, uuid, uuid) from public, anon;
grant execute on function public.open_ticket(uuid, text, text, text, uuid, uuid) to authenticated;

-- 5. Assign or reassign. Reassigning (another engineer already has it) needs a reason. The same engineer: nothing changes.
create or replace function private.assign_ticket(p_ticket uuid, p_engineer uuid, p_reason text)
returns public.tickets language plpgsql security definer set search_path = '' as $$
declare v_t public.tickets; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room assigns tickets.'; end if;
  select * into v_t from public.tickets where id = p_ticket for update;
  if not found then raise exception 'Ticket not found.'; end if;
  if v_t.status not in ('open', 'assigned') then raise exception 'This ticket can no longer be assigned here.'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_engineer and p.role = 'engineer' and p.active) then
    raise exception 'Choose an active technical engineer.';
  end if;
  if v_t.engineer_id = p_engineer then return v_t; end if;
  if v_t.engineer_id is not null and v_reason is null then raise exception 'Write why the ticket moves to another engineer.'; end if;
  if length(v_reason) > 500 then raise exception 'The text is too long (500 letters at most).'; end if;
  update public.tickets set engineer_id = p_engineer, status = 'assigned', assigned_by = (select auth.uid()), assigned_at = now()
  where id = p_ticket returning * into v_t;
  insert into public.ticket_events (ticket_id, kind, engineer_id, note, by_user)
  values (p_ticket, case when v_reason is null then 'assigned' else 'reassigned' end, p_engineer, v_reason, (select auth.uid()));
  return v_t;
end $$;
revoke execute on function private.assign_ticket(uuid, uuid, text) from public, anon;
grant execute on function private.assign_ticket(uuid, uuid, text) to authenticated;
create or replace function public.assign_ticket(p_ticket uuid, p_engineer uuid, p_reason text)
returns public.tickets language sql security invoker set search_path = '' as $$ select * from private.assign_ticket(p_ticket, p_engineer, p_reason) $$;
revoke execute on function public.assign_ticket(uuid, uuid, text) from public, anon;
grant execute on function public.assign_ticket(uuid, uuid, text) to authenticated;

-- 6. The Tickets page: every ticket with its meter, issue and engineer; urgent first, then oldest.
create or replace function private.tickets_list()
returns table (id uuid, code text, installation_id uuid, task_id text, customer_name text, customer_account text, new_serial text,
               team text, feeder text, area text, latitude double precision, longitude double precision,
               issue_id bigint, issue_reason text, issue_note text, priority text, need text, status text,
               engineer_id uuid, engineer_name text, assigned_at timestamptz, opened_by uuid, opened_at timestamptz,
               closed_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'engineer', 'manager', 'office') then raise exception 'Not allowed.'; end if;
  return query
    select t.id, t.code, t.installation_id, i.task_id, i.customer_name, i.customer_account, i.new_serial, i.team, i.feeder, i.area,
      i.latitude, i.longitude, t.issue_id, x.reason, x.note, t.priority, t.need, t.status, t.engineer_id, p.full_name,
      t.assigned_at, t.opened_by, t.opened_at, t.closed_at,
      (select max(e.at) from public.ticket_events e where e.ticket_id = t.id)
    from public.tickets t
    join public.installations i on i.id = t.installation_id
    join public.meter_issues x on x.id = t.issue_id
    left join public.profiles p on p.id = t.engineer_id
    order by (t.status = 'closed'), (t.priority = 'urgent') desc, t.opened_at, t.code;
end $$;
revoke execute on function private.tickets_list() from public, anon;
grant execute on function private.tickets_list() to authenticated;
create or replace function public.tickets_list()
returns table (id uuid, code text, installation_id uuid, task_id text, customer_name text, customer_account text, new_serial text,
               team text, feeder text, area text, latitude double precision, longitude double precision,
               issue_id bigint, issue_reason text, issue_note text, priority text, need text, status text,
               engineer_id uuid, engineer_name text, assigned_at timestamptz, opened_by uuid, opened_at timestamptz,
               closed_at timestamptz, updated_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.tickets_list() $$;
revoke execute on function public.tickets_list() from public, anon;
grant execute on function public.tickets_list() to authenticated;

-- 7. A ticket's history, newest first.
create or replace function private.ticket_history(p_id uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'engineer', 'manager', 'office') then raise exception 'Not allowed.'; end if;
  return coalesce((select json_agg(json_build_object('kind', e.kind, 'engineer', e.engineer_id, 'note', e.note, 'by', e.by_user, 'at', e.at)
                                   order by e.at desc, e.id desc)
                   from public.ticket_events e where e.ticket_id = p_id), '[]'::json);
end $$;
revoke execute on function private.ticket_history(uuid) from public, anon;
grant execute on function private.ticket_history(uuid) to authenticated;
create or replace function public.ticket_history(p_id uuid)
returns json language sql stable security invoker set search_path = '' as $$ select private.ticket_history(p_id) $$;
revoke execute on function public.ticket_history(uuid) from public, anon;
grant execute on function public.ticket_history(uuid) to authenticated;

-- 8. A technical issue cannot be closed while its ticket is not closed (closing the ticket, phase 26, closes the issue).
create or replace function private.close_meter_issue(p_issue bigint, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_note text := btrim(coalesce(p_note, '')); v_code text;
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room closes technical issues.'; end if;
  if v_note = '' then raise exception 'Write how the issue was solved.'; end if;
  if length(v_note) > 300 then raise exception 'The note is too long (300 letters at most).'; end if;
  select t.code into v_code from public.tickets t where t.issue_id = p_issue and t.status <> 'closed';
  if found then raise exception 'This issue has an open ticket (%). Close the ticket instead.', v_code; end if;
  update public.meter_issues set closed_by = (select auth.uid()), closed_at = now(), close_note = v_note
  where id = p_issue and closed_at is null;
  if not found then raise exception 'This issue is already closed.'; end if;
end $$;
revoke execute on function private.close_meter_issue(bigint, text) from public, anon;
grant execute on function private.close_meter_issue(bigint, text) to authenticated;
