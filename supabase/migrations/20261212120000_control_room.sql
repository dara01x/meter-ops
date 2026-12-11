-- Phase 23: the control room's four statuses (design docs/artifacts/phase-23-control-room.html, approved 2026-12-12).
-- Additive for the mini form: nothing in installations or the mini form changes; meters are only read.
-- Status 1 accepted (office review) and 2 HEXING (phases 21-22) are read from what exists; 3 communicating and
-- 4 technical issue are new: three tables below. Nothing is deleted; reports are undone and issues closed with a note.

-- 1. Communication reports uploaded (HEXING's system lists which meters communicate).
create table public.meter_comm_reports (
  id uuid primary key default gen_random_uuid(),
  file_name text not null check (length(file_name) between 1 and 200),
  made_by uuid references auth.users(id) on delete set null,
  made_at timestamptz not null default now(),
  row_count int not null,
  communicating int not null,
  not_communicating int not null,
  ignored int not null,        -- rows whose meter number is not an accepted meter of ours
  columns jsonb,               -- the column choice, offered again next time
  client_id uuid not null unique,
  undone_by uuid references auth.users(id) on delete set null,
  undone_at timestamptz,
  undo_reason text,
  check ((undone_at is null) = (undo_reason is null))
);
create index meter_comm_reports_made_by_idx on public.meter_comm_reports (made_by);
create index meter_comm_reports_undone_by_idx on public.meter_comm_reports (undone_by);

-- 2. Each communication check: from a report, or by hand (report_id null).
create table public.meter_comm_checks (
  id bigint generated always as identity primary key,
  installation_id uuid not null references public.installations(id),
  communicating boolean not null,
  seen_at timestamptz,         -- last communication time, when the report gives it
  report_id uuid references public.meter_comm_reports(id),
  note text check (note is null or length(note) <= 300),
  raw jsonb,                   -- the report row as it came
  made_by uuid references auth.users(id) on delete set null,
  made_at timestamptz not null default now(),
  client_id uuid unique,       -- a mark by hand sent twice is saved once
  unique (report_id, installation_id)
);
create index meter_comm_checks_installation_idx on public.meter_comm_checks (installation_id, made_at desc);
create index meter_comm_checks_report_idx on public.meter_comm_checks (report_id);
create index meter_comm_checks_made_by_idx on public.meter_comm_checks (made_by);

-- 3. Technical issues: one open per meter; closed with a note.
create table public.meter_issues (
  id bigint generated always as identity primary key,
  installation_id uuid not null references public.installations(id),
  reason text not null check (reason in ('no_comm', 'wrong_reading', 'damaged', 'wiring', 'broken_seal', 'other')),
  note text check (note is null or length(note) <= 300),
  opened_by uuid references auth.users(id) on delete set null,
  opened_at timestamptz not null default now(),
  closed_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz,
  close_note text check (close_note is null or length(close_note) <= 300),
  client_id uuid unique,
  check ((closed_at is null) = (close_note is null)),
  check (reason <> 'other' or note is not null)
);
create unique index meter_issues_one_open on public.meter_issues (installation_id) where closed_at is null;
create index meter_issues_installation_idx on public.meter_issues (installation_id, opened_at desc);
create index meter_issues_opened_by_idx on public.meter_issues (opened_by);
create index meter_issues_closed_by_idx on public.meter_issues (closed_by);

alter table public.meter_comm_reports enable row level security;
alter table public.meter_comm_checks enable row level security;
alter table public.meter_issues enable row level security;
revoke all on public.meter_comm_reports, public.meter_comm_checks, public.meter_issues from anon, authenticated;
grant select on public.meter_comm_reports, public.meter_comm_checks, public.meter_issues to authenticated;
create policy "comm reports read" on public.meter_comm_reports for select to authenticated
  using ((select private.has_role('control', 'admin', 'office', 'engineer', 'manager')));
create policy "comm checks read" on public.meter_comm_checks for select to authenticated
  using ((select private.has_role('control', 'admin', 'office', 'engineer', 'manager')));
create policy "meter issues read" on public.meter_issues for select to authenticated
  using ((select private.has_role('control', 'admin', 'office', 'engineer', 'manager')));

-- 4. Live statuses.
-- Communication = the latest check that is not from an undone report.
create or replace function private.meter_comm_live()
returns table (installation_id uuid, communicating boolean, made_at timestamptz, seen_at timestamptz, report_id uuid, made_by uuid)
language sql stable security definer set search_path = '' as $$
  select distinct on (c.installation_id) c.installation_id, c.communicating, c.made_at, c.seen_at, c.report_id, c.made_by
  from public.meter_comm_checks c left join public.meter_comm_reports r on r.id = c.report_id
  where r.undone_at is null
  order by c.installation_id, c.made_at desc, c.id desc
$$;
revoke execute on function private.meter_comm_live() from public, anon, authenticated;

-- HEXING = the result in the newest file (still in force) that has one; else "in a file"; else "not sent".
create or replace function private.meter_hexing_live()
returns table (installation_id uuid, state text, file_code text, at timestamptz, message text)
language sql stable security definer set search_path = '' as $$
  with infile as (
    select distinct on (m.installation_id) m.installation_id, f.code, f.made_at
    from public.hexing_file_meters m join public.hexing_files f on f.id = m.file_id
    where f.status <> 'cancelled'
    order by m.installation_id, f.made_at desc, length(f.code) desc, f.code desc),
  res as (
    select distinct on (r.installation_id) r.installation_id, r.result, r.message, f.code, i.made_at
    from private.hexing_live_results() r
    join public.hexing_files f on f.id = r.file_id and f.status <> 'cancelled'
    join public.hexing_results h on h.file_id = r.file_id and h.installation_id = r.installation_id
    join public.hexing_imports i on i.id = h.import_id and i.undone_at is null
    order by r.installation_id, f.made_at desc, length(f.code) desc, f.code desc, i.made_at desc)
  select coalesce(res.installation_id, infile.installation_id),
    coalesce(res.result, 'in_file'), coalesce(res.code, infile.code), coalesce(res.made_at, infile.made_at), res.message
  from infile full join res on res.installation_id = infile.installation_id
$$;
revoke execute on function private.meter_hexing_live() from public, anon, authenticated;

-- 5. The Meters page: every accepted meter with its four statuses.
create or replace function private.control_meters()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text, area text,
               feeder text, transformer text, meter_type text, is_encroachment boolean, latitude double precision,
               longitude double precision, reviewed_at timestamptz, reviewed_by uuid,
               hexing text, hexing_file text, hexing_at timestamptz, hexing_msg text,
               comm boolean, comm_at timestamptz, comm_seen_at timestamptz, comm_hand boolean,
               issue_id bigint, issue_reason text, issue_note text, issue_at timestamptz, issue_by uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'office', 'engineer', 'manager') then raise exception 'Not allowed.'; end if;
  return query
    select i.id, i.task_id, i.customer_name, i.customer_account, i.new_serial, i.team, i.area, i.feeder, i.transformer,
      i.meter_type, coalesce(i.is_encroachment, false), i.latitude, i.longitude, i.reviewed_at, i.reviewed_by,
      coalesce(h.state, 'not_sent'), h.file_code, h.at, h.message,
      c.communicating, c.made_at, c.seen_at, c.report_id is null and c.installation_id is not null,
      x.id, x.reason, x.note, x.opened_at, x.opened_by
    from public.installations i
    left join private.meter_hexing_live() h on h.installation_id = i.id
    left join private.meter_comm_live() c on c.installation_id = i.id
    left join public.meter_issues x on x.installation_id = i.id and x.closed_at is null
    where i.status = 'approved'
    order by i.reviewed_at desc nulls last, i.id;
end $$;
revoke execute on function private.control_meters() from public, anon;
grant execute on function private.control_meters() to authenticated;
create or replace function public.control_meters()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text, area text,
               feeder text, transformer text, meter_type text, is_encroachment boolean, latitude double precision,
               longitude double precision, reviewed_at timestamptz, reviewed_by uuid,
               hexing text, hexing_file text, hexing_at timestamptz, hexing_msg text,
               comm boolean, comm_at timestamptz, comm_seen_at timestamptz, comm_hand boolean,
               issue_id bigint, issue_reason text, issue_note text, issue_at timestamptz, issue_by uuid)
language sql stable security invoker set search_path = '' as $$ select * from private.control_meters() $$;
revoke execute on function public.control_meters() from public, anon;
grant execute on function public.control_meters() to authenticated;

-- 6. One meter's history: review, HEXING files and results, communication checks, issues. Newest first.
create or replace function private.control_meter_history(p_id uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'office', 'engineer', 'manager') then raise exception 'Not allowed.'; end if;
  return coalesce((select json_agg(row_to_json(e) order by e.at desc, e.ord desc) from (
    select 1 as ord, 'review' as kind, v.action as what, v.at, v.by_user as by, v.note as note, null::text as ref, false as undone
      from public.installation_events v where v.installation_id = p_id
    union all
    select 2, 'file', f.status, f.made_at, f.made_by, f.cancel_reason, f.code, f.status = 'cancelled'
      from public.hexing_file_meters m join public.hexing_files f on f.id = m.file_id where m.installation_id = p_id
    union all
    select 3, 'result', h.result, i.made_at, i.made_by, h.message, f.code || ' · ' || i.file_name, i.undone_at is not null
      from public.hexing_results h join public.hexing_imports i on i.id = h.import_id join public.hexing_files f on f.id = h.file_id
      where h.installation_id = p_id
    union all
    select 4, 'comm', case when c.communicating then 'yes' else 'no' end, c.made_at, c.made_by,
        coalesce(c.note, case when c.seen_at is not null then to_char(c.seen_at at time zone 'Asia/Baghdad', 'DD/MM/YYYY HH24:MI') end),
        r.file_name, r.undone_at is not null
      from public.meter_comm_checks c left join public.meter_comm_reports r on r.id = c.report_id where c.installation_id = p_id
    union all
    select 5, 'issue_open', x.reason, x.opened_at, x.opened_by, x.note, null, false from public.meter_issues x where x.installation_id = p_id
    union all
    select 6, 'issue_close', x.reason, x.closed_at, x.closed_by, x.close_note, null, false
      from public.meter_issues x where x.installation_id = p_id and x.closed_at is not null
  ) e), '[]'::json);
end $$;
revoke execute on function private.control_meter_history(uuid) from public, anon;
grant execute on function private.control_meter_history(uuid) to authenticated;
create or replace function public.control_meter_history(p_id uuid)
returns json language sql stable security invoker set search_path = '' as $$ select private.control_meter_history(p_id) $$;
revoke execute on function public.control_meter_history(uuid) from public, anon;
grant execute on function public.control_meter_history(uuid) to authenticated;

-- 7. Mark communication by hand.
create or replace function private.mark_meter_comm(p_id uuid, p_comm boolean, p_note text, p_client uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room updates meters.'; end if;
  if p_comm is null then raise exception 'Say whether the meter communicates.'; end if;
  if length(v_note) > 300 then raise exception 'The note is too long (300 letters at most).'; end if;
  if p_client is not null and exists (select 1 from public.meter_comm_checks c where c.client_id = p_client) then return; end if;
  if not exists (select 1 from public.installations i where i.id = p_id and i.status = 'approved') then
    raise exception 'This meter is not accepted.';
  end if;
  insert into public.meter_comm_checks (installation_id, communicating, note, made_by, client_id)
  values (p_id, p_comm, v_note, (select auth.uid()), p_client);
end $$;
revoke execute on function private.mark_meter_comm(uuid, boolean, text, uuid) from public, anon;
grant execute on function private.mark_meter_comm(uuid, boolean, text, uuid) to authenticated;
create or replace function public.mark_meter_comm(p_id uuid, p_comm boolean, p_note text, p_client uuid)
returns void language sql security invoker set search_path = '' as $$ select private.mark_meter_comm(p_id, p_comm, p_note, p_client) $$;
revoke execute on function public.mark_meter_comm(uuid, boolean, text, uuid) from public, anon;
grant execute on function public.mark_meter_comm(uuid, boolean, text, uuid) to authenticated;

-- 8. Technical issues: open (reason from the list; "other" needs a note) and close (note required).
create or replace function private.open_meter_issue(p_id uuid, p_reason text, p_note text, p_client uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_id bigint;
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room records technical issues.'; end if;
  if p_client is not null then
    select x.id into v_id from public.meter_issues x where x.client_id = p_client;
    if found then return v_id; end if;
  end if;
  if p_reason is null or p_reason not in ('no_comm', 'wrong_reading', 'damaged', 'wiring', 'broken_seal', 'other') then
    raise exception 'Pick the reason.';
  end if;
  if p_reason = 'other' and v_note is null then raise exception 'Write what the issue is.'; end if;
  if length(v_note) > 300 then raise exception 'The note is too long (300 letters at most).'; end if;
  if not exists (select 1 from public.installations i where i.id = p_id and i.status = 'approved') then
    raise exception 'This meter is not accepted.';
  end if;
  if exists (select 1 from public.meter_issues x where x.installation_id = p_id and x.closed_at is null) then
    raise exception 'This meter already has an open technical issue.';
  end if;
  insert into public.meter_issues (installation_id, reason, note, opened_by, client_id)
  values (p_id, p_reason, v_note, (select auth.uid()), p_client) returning id into v_id;
  return v_id;
end $$;
revoke execute on function private.open_meter_issue(uuid, text, text, uuid) from public, anon;
grant execute on function private.open_meter_issue(uuid, text, text, uuid) to authenticated;
create or replace function public.open_meter_issue(p_id uuid, p_reason text, p_note text, p_client uuid)
returns bigint language sql security invoker set search_path = '' as $$ select private.open_meter_issue(p_id, p_reason, p_note, p_client) $$;
revoke execute on function public.open_meter_issue(uuid, text, text, uuid) from public, anon;
grant execute on function public.open_meter_issue(uuid, text, text, uuid) to authenticated;

create or replace function private.close_meter_issue(p_issue bigint, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_note text := btrim(coalesce(p_note, ''));
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room closes technical issues.'; end if;
  if v_note = '' then raise exception 'Write how the issue was solved.'; end if;
  if length(v_note) > 300 then raise exception 'The note is too long (300 letters at most).'; end if;
  update public.meter_issues set closed_by = (select auth.uid()), closed_at = now(), close_note = v_note
  where id = p_issue and closed_at is null;
  if not found then raise exception 'This issue is already closed.'; end if;
end $$;
revoke execute on function private.close_meter_issue(bigint, text) from public, anon;
grant execute on function private.close_meter_issue(bigint, text) to authenticated;
create or replace function public.close_meter_issue(p_issue bigint, p_note text)
returns void language sql security invoker set search_path = '' as $$ select private.close_meter_issue(p_issue, p_note) $$;
revoke execute on function public.close_meter_issue(bigint, text) from public, anon;
grant execute on function public.close_meter_issue(bigint, text) to authenticated;

-- 9. The communication report. p_rows = [{"m": "meter number", "ok": true|false, "seen": "ISO time or null", "raw": {...}}]
--    (read in the browser). Matched by meter number to accepted meters; the newest accepted wins if a number repeats.
create or replace function private.try_ts(p text)
returns timestamptz language plpgsql stable set search_path = '' as $$
begin
  return nullif(btrim(coalesce(p, '')), '')::timestamptz;
exception when others then return null;
end $$;
revoke execute on function private.try_ts(text) from public, anon, authenticated;

create or replace function private.comm_match(p_rows jsonb)
returns table (idx int, meter_no text, installation_id uuid, ok boolean, seen_at timestamptz, was boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select (e.ord - 1)::int as idx, btrim(e.v ->> 'm') as meter_no, coalesce((e.v ->> 'ok')::boolean, false) as ok,
           private.try_ts(e.v ->> 'seen') as seen_at
    from jsonb_array_elements(p_rows) with ordinality e(v, ord)),
  m as (
    select distinct on (btrim(i.new_serial)) btrim(i.new_serial) as meter_no, i.id
    from public.installations i
    where i.status = 'approved' and coalesce(btrim(i.new_serial), '') <> ''
    order by btrim(i.new_serial), i.reviewed_at desc nulls last, i.id)
  select r.idx, r.meter_no, m.id, r.ok, r.seen_at, c.communicating
  from r left join m on m.meter_no = r.meter_no
  left join private.meter_comm_live() c on c.installation_id = m.id
  order by r.idx
$$;
revoke execute on function private.comm_match(jsonb) from public, anon, authenticated;

create or replace function private.preview_comm_report(p_rows jsonb)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room uploads communication reports.'; end if;
  perform private.hexing_check_rows(p_rows);
  return (
    with a as (select * from private.comm_match(p_rows)),
    one as (select distinct on (a.installation_id) a.* from a where a.installation_id is not null order by a.installation_id, a.idx desc)
    select json_build_object(
      'rows', (select count(*) from a),
      'communicating', (select count(*) from one where one.ok),
      'not_communicating', (select count(*) from one where not one.ok),
      'ignored', (select count(*) from a where a.installation_id is null),
      'started', (select count(*) from one where one.ok and one.was is distinct from true),
      'stopped', (select count(*) from one where not one.ok and one.was is true),
      'not_found', coalesce((select json_agg(x.meter_no) from (select a.meter_no from a where a.installation_id is null order by a.idx limit 20) x), '[]'::json))
  );
end $$;
revoke execute on function private.preview_comm_report(jsonb) from public, anon;
grant execute on function private.preview_comm_report(jsonb) to authenticated;
create or replace function public.preview_comm_report(p_rows jsonb)
returns json language sql stable security invoker set search_path = '' as $$ select private.preview_comm_report(p_rows) $$;
revoke execute on function public.preview_comm_report(jsonb) from public, anon;
grant execute on function public.preview_comm_report(jsonb) to authenticated;

create or replace function private.save_comm_report(p_file_name text, p_client uuid, p_columns jsonb, p_rows jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_yes int; v_no int; v_ign int; v_n int;
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room uploads communication reports.'; end if;
  if p_client is null then raise exception 'Missing client id.'; end if;
  select x.id into v_id from public.meter_comm_reports x where x.client_id = p_client;
  if found then return (select row_to_json(x) from public.meter_comm_reports x where x.id = v_id); end if;
  perform private.hexing_check_rows(p_rows);
  perform pg_advisory_xact_lock(hashtext('public.meter_comm_reports'));
  select x.id into v_id from public.meter_comm_reports x where x.client_id = p_client;
  if found then return (select row_to_json(x) from public.meter_comm_reports x where x.id = v_id); end if;

  with a as (select * from private.comm_match(p_rows)),
  one as (select distinct on (a.installation_id) a.* from a where a.installation_id is not null order by a.installation_id, a.idx desc)
  select (select count(*) from one where one.ok), (select count(*) from one where not one.ok),
         (select count(*) from a where a.installation_id is null), (select count(*) from a)
    into v_yes, v_no, v_ign, v_n;
  if v_yes + v_no = 0 then raise exception 'No meter number in this file is an accepted meter of ours.'; end if;

  insert into public.meter_comm_reports (file_name, made_by, row_count, communicating, not_communicating, ignored, columns, client_id)
  values (left(coalesce(nullif(btrim(p_file_name), ''), 'report'), 200), (select auth.uid()), v_n, v_yes, v_no, v_ign, p_columns, p_client)
  returning id into v_id;
  insert into public.meter_comm_checks (installation_id, communicating, seen_at, report_id, raw, made_by)
  select distinct on (a.installation_id) a.installation_id, a.ok, a.seen_at, v_id, p_rows -> a.idx -> 'raw', (select auth.uid())
  from private.comm_match(p_rows) a where a.installation_id is not null order by a.installation_id, a.idx desc;
  return (select row_to_json(x) from public.meter_comm_reports x where x.id = v_id);
end $$;
revoke execute on function private.save_comm_report(text, uuid, jsonb, jsonb) from public, anon;
grant execute on function private.save_comm_report(text, uuid, jsonb, jsonb) to authenticated;
create or replace function public.save_comm_report(p_file_name text, p_client uuid, p_columns jsonb, p_rows jsonb)
returns json language sql security invoker set search_path = '' as $$ select private.save_comm_report(p_file_name, p_client, p_columns, p_rows) $$;
revoke execute on function public.save_comm_report(text, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_comm_report(text, uuid, jsonb, jsonb) to authenticated;

create or replace function private.undo_comm_report(p_id uuid, p_reason text)
returns json language plpgsql security definer set search_path = '' as $$
declare v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room undoes communication reports.'; end if;
  if v_reason = '' then raise exception 'Write why the report is undone.'; end if;
  if length(v_reason) > 300 then raise exception 'The reason is too long (300 letters at most).'; end if;
  update public.meter_comm_reports set undone_by = (select auth.uid()), undone_at = now(), undo_reason = v_reason
  where id = p_id and undone_at is null;
  if not found then raise exception 'This report is already undone.'; end if;
  return (select row_to_json(x) from public.meter_comm_reports x where x.id = p_id);
end $$;
revoke execute on function private.undo_comm_report(uuid, text) from public, anon;
grant execute on function private.undo_comm_report(uuid, text) to authenticated;
create or replace function public.undo_comm_report(p_id uuid, p_reason text)
returns json language sql security invoker set search_path = '' as $$ select private.undo_comm_report(p_id, p_reason) $$;
revoke execute on function public.undo_comm_report(uuid, text) from public, anon;
grant execute on function public.undo_comm_report(uuid, text) to authenticated;
