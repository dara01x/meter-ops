-- Phase 22: HEXING's result file (design docs/artifacts/phase-22-hexing-import.html, approved 2026-12-11).
-- Additive for the mini form: nothing in installations or the mini form changes; the meters are only read.
-- It replaces some phase 21 functions (ours only) so they also show the results.

-- 1. The results uploaded, and each meter's result. Nothing is deleted; an upload can be undone with a reason.
create table public.hexing_imports (
  id uuid primary key default gen_random_uuid(),
  file_name text not null check (length(file_name) between 1 and 200),
  made_by uuid references auth.users(id) on delete set null,
  made_at timestamptz not null default now(),
  row_count int not null,
  registered int not null,
  refused int not null,
  same int not null,          -- rows already saved before with the same result
  ignored int not null,       -- rows whose meter number is in none of our files
  columns jsonb,              -- the column choice, offered again next time
  client_id uuid not null unique,
  undone_by uuid references auth.users(id) on delete set null,
  undone_at timestamptz,
  undo_reason text,
  check ((undone_at is null) = (undo_reason is null))
);
create index hexing_imports_made_by_idx on public.hexing_imports (made_by);
create index hexing_imports_undone_by_idx on public.hexing_imports (undone_by);

create table public.hexing_results (
  id bigint generated always as identity primary key,
  import_id uuid not null references public.hexing_imports(id),
  file_id uuid not null references public.hexing_files(id),
  installation_id uuid not null references public.installations(id),
  result text not null check (result in ('registered', 'refused')),
  message text,               -- HEXING's reason
  raw jsonb,                  -- the row as it came
  unique (import_id, installation_id)
);
create index hexing_results_file_idx on public.hexing_results (file_id, installation_id);
create index hexing_results_installation_idx on public.hexing_results (installation_id);

alter table public.hexing_imports enable row level security;
alter table public.hexing_results enable row level security;
revoke all on public.hexing_imports, public.hexing_results from anon, authenticated;
grant select on public.hexing_imports, public.hexing_results to authenticated;
create policy "hexing imports read" on public.hexing_imports for select to authenticated
  using ((select private.has_role('control', 'admin', 'office', 'engineer', 'manager')));
create policy "hexing results read" on public.hexing_results for select to authenticated
  using ((select private.has_role('control', 'admin', 'office', 'engineer', 'manager')));

-- 2. The live result of each meter in each file: the latest from an upload not undone.
create or replace function private.hexing_live_results()
returns table (file_id uuid, installation_id uuid, result text, message text)
language sql stable security definer set search_path = '' as $$
  select distinct on (h.file_id, h.installation_id) h.file_id, h.installation_id, h.result, h.message
  from public.hexing_results h join public.hexing_imports i on i.id = h.import_id
  where i.undone_at is null
  order by h.file_id, h.installation_id, i.made_at desc, h.id desc
$$;
revoke execute on function private.hexing_live_results() from public, anon, authenticated;

-- 3. Ready to send (replaces phase 21's): also a meter HEXING refused in its latest file comes back,
--    with the reason. A file still in force = not cancelled.
drop function public.hexing_ready();
drop function private.hexing_ready();
drop function private.hexing_ready_rows();

create function private.hexing_ready_rows()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text,
               meter_type text, reviewed_at timestamptz, changed_from text, refused_from text, refused_msg text)
language sql stable security definer set search_path = '' as $$
  with last as (
    select distinct on (m.installation_id) m.installation_id, m.row, f.id as file_id, f.code
    from public.hexing_file_meters m join public.hexing_files f on f.id = m.file_id
    where f.status <> 'cancelled'
    order by m.installation_id, f.made_at desc, length(f.code) desc, f.code desc)
  select i.id, i.task_id, i.customer_name, i.customer_account, i.new_serial, i.team, i.meter_type, i.reviewed_at,
    case when l.installation_id is not null and not private.hexing_same(l.row, private.hexing_row(i)) then l.code end,
    case when r.result = 'refused' then l.code end,
    case when r.result = 'refused' then coalesce(r.message, '') end
  from public.installations i
  left join last l on l.installation_id = i.id
  left join private.hexing_live_results() r on r.file_id = l.file_id and r.installation_id = i.id
  where i.status = 'approved' and not coalesce(i.is_encroachment, false)
    and (l.installation_id is null or not private.hexing_same(l.row, private.hexing_row(i)) or r.result = 'refused')
  order by i.reviewed_at nulls first, i.submitted_at, i.id
$$;
revoke execute on function private.hexing_ready_rows() from public, anon, authenticated;

create function private.hexing_ready()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text,
               meter_type text, reviewed_at timestamptz, changed_from text, refused_from text, refused_msg text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room makes HEXING files.'; end if;
  return query select * from private.hexing_ready_rows();
end $$;
revoke execute on function private.hexing_ready() from public, anon;
grant execute on function private.hexing_ready() to authenticated;
create function public.hexing_ready()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text,
               meter_type text, reviewed_at timestamptz, changed_from text, refused_from text, refused_msg text)
language sql stable security invoker set search_path = '' as $$ select * from private.hexing_ready() $$;
revoke execute on function public.hexing_ready() from public, anon;
grant execute on function public.hexing_ready() to authenticated;

-- 4. One file (replaces phase 21's): each meter's result, and the uploads that touched the file.
create or replace function private.hexing_file_json(p_id uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'id', f.id, 'code', f.code, 'made_at', f.made_at, 'made_by', f.made_by, 'meter_count', f.meter_count,
    'status', f.status, 'cancelled_by', f.cancelled_by, 'cancelled_at', f.cancelled_at, 'cancel_reason', f.cancel_reason,
    'meters', coalesce((
      select json_agg(json_build_object(
        'installation_id', m.installation_id, 'team', i.team, 'row', m.row,
        'state', case when i.status <> 'approved' then 'not_accepted'
                      when private.hexing_same(m.row, private.hexing_row(i)) then 'same' else 'changed' end,
        'result', r.result, 'message', r.message)
        order by m.row ->> 'installation_no')
      from public.hexing_file_meters m join public.installations i on i.id = m.installation_id
      left join private.hexing_live_results() r on r.file_id = m.file_id and r.installation_id = m.installation_id
      where m.file_id = f.id), '[]'::json),
    'imports', coalesce((
      select json_agg(json_build_object(
        'id', x.id, 'file_name', x.file_name, 'made_by', x.made_by, 'made_at', x.made_at, 'row_count', x.row_count,
        'registered', x.registered, 'refused', x.refused, 'undone_by', x.undone_by, 'undone_at', x.undone_at, 'undo_reason', x.undo_reason)
        order by x.made_at desc)
      from public.hexing_imports x
      where exists (select 1 from public.hexing_results h where h.import_id = x.id and h.file_id = f.id)), '[]'::json))
  from public.hexing_files f where f.id = p_id
$$;
revoke execute on function private.hexing_file_json(uuid) from public, anon, authenticated;

-- 5. The list of files (replaces phase 21's): with how many registered and refused.
drop function public.hexing_files_list();
drop function private.hexing_files_list();
create function private.hexing_files_list()
returns table (id uuid, code text, made_at timestamptz, made_by uuid, meter_count int, status text,
               cancelled_by uuid, cancelled_at timestamptz, cancel_reason text, changed int, registered int, refused int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'office', 'engineer', 'manager') then raise exception 'Not allowed.'; end if;
  return query
    with r as (select * from private.hexing_live_results())
    select f.id, f.code, f.made_at, f.made_by, f.meter_count, f.status, f.cancelled_by, f.cancelled_at, f.cancel_reason,
      case when f.status = 'cancelled' then 0 else (
        select count(*)::int from public.hexing_file_meters m join public.installations i on i.id = m.installation_id
        where m.file_id = f.id and (i.status <> 'approved' or not private.hexing_same(m.row, private.hexing_row(i)))) end,
      (select count(*)::int from r where r.file_id = f.id and r.result = 'registered'),
      (select count(*)::int from r where r.file_id = f.id and r.result = 'refused')
    from public.hexing_files f order by f.made_at desc;
end $$;
revoke execute on function private.hexing_files_list() from public, anon;
grant execute on function private.hexing_files_list() to authenticated;
create function public.hexing_files_list()
returns table (id uuid, code text, made_at timestamptz, made_by uuid, meter_count int, status text,
               cancelled_by uuid, cancelled_at timestamptz, cancel_reason text, changed int, registered int, refused int)
language sql stable security invoker set search_path = '' as $$ select * from private.hexing_files_list() $$;
revoke execute on function public.hexing_files_list() from public, anon;
grant execute on function public.hexing_files_list() to authenticated;

-- 6. A file that has a result cannot be cancelled (undo the result first). Replaces phase 21's.
create or replace function private.cancel_hexing_file(p_id uuid, p_reason text)
returns json language plpgsql security definer set search_path = '' as $$
declare v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room cancels HEXING files.'; end if;
  if v_reason = '' then raise exception 'Write why the file is cancelled.'; end if;
  if length(v_reason) > 300 then raise exception 'The reason is too long (300 letters at most).'; end if;
  if exists (select 1 from private.hexing_live_results() r where r.file_id = p_id) then
    raise exception 'This file already has HEXING''s result: undo the result first.';
  end if;
  update public.hexing_files set status = 'cancelled', cancelled_by = (select auth.uid()), cancelled_at = now(), cancel_reason = v_reason
  where id = p_id and status = 'waiting';
  if not found then raise exception 'Only a file waiting for HEXING''s result can be cancelled.'; end if;
  return private.hexing_file_json(p_id);
end $$;

-- 7. Match the rows of HEXING's result to our files by meter number.
--    p_rows = [{"m": "meter number", "ok": true|false, "msg": "reason", "raw": {...}}, ...] (read in the browser).
--    state: new (a result to save) · same (already saved with this result) · not_found (in none of our files).
create or replace function private.hexing_match(p_rows jsonb)
returns table (idx int, meter_no text, installation_id uuid, file_id uuid, file_code text, task_id text,
               customer_name text, ok boolean, message text, state text)
language sql stable security definer set search_path = '' as $$
  with r as (
    select (e.ord - 1)::int as idx, btrim(e.v ->> 'm') as meter_no, coalesce((e.v ->> 'ok')::boolean, false) as ok,
           nullif(left(btrim(coalesce(e.v ->> 'msg', '')), 300), '') as message
    from jsonb_array_elements(p_rows) with ordinality e(v, ord)),
  fm as (
    select distinct on (m.row ->> 'meter_no') m.row ->> 'meter_no' as meter_no, m.installation_id, f.id as file_id, f.code
    from public.hexing_file_meters m join public.hexing_files f on f.id = m.file_id
    where f.status <> 'cancelled'
    order by m.row ->> 'meter_no', f.made_at desc, length(f.code) desc, f.code desc)
  select r.idx, r.meter_no, fm.installation_id, fm.file_id, fm.code, i.task_id, i.customer_name, r.ok, r.message,
    case when fm.installation_id is null then 'not_found'
         when l.result = case when r.ok then 'registered' else 'refused' end then 'same'
         else 'new' end
  from r left join fm on fm.meter_no = r.meter_no
  left join public.installations i on i.id = fm.installation_id
  left join private.hexing_live_results() l on l.file_id = fm.file_id and l.installation_id = fm.installation_id
  order by r.idx
$$;
revoke execute on function private.hexing_match(jsonb) from public, anon, authenticated;

create or replace function private.hexing_check_rows(p_rows jsonb)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'The file has no rows.'; end if;
  if jsonb_array_length(p_rows) > 20000 then raise exception 'Too many rows (at most 20000).'; end if;
end $$;
revoke execute on function private.hexing_check_rows(jsonb) from public, anon, authenticated;

-- What would be saved (nothing is saved).
create or replace function private.preview_hexing_result(p_rows jsonb)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room uploads HEXING''s result.'; end if;
  perform private.hexing_check_rows(p_rows);
  return (
    with m as (select * from private.hexing_match(p_rows))
    select json_build_object(
      'rows', (select count(*) from m),
      'registered', (select count(distinct m.installation_id) from m where m.state = 'new' and m.ok),
      'refused', (select count(distinct m.installation_id) from m where m.state = 'new' and not m.ok),
      'same', (select count(*) from m where m.state = 'same'),
      'ignored', (select count(*) from m where m.state = 'not_found'),
      'files', coalesce((select json_agg(json_build_object('code', x.code, 'answered', x.answered, 'total', x.total) order by x.code)
        from (select f.code, f.meter_count as total, count(distinct m.installation_id) as answered
              from m join public.hexing_files f on f.id = m.file_id where m.state <> 'not_found' group by f.code, f.meter_count) x), '[]'::json),
      'reasons', coalesce((select json_agg(json_build_object('message', x.message, 'n', x.n) order by x.n desc)
        from (select coalesce(m.message, '') as message, count(*) as n from m where m.state = 'new' and not m.ok group by 1) x), '[]'::json),
      'not_found', coalesce((select json_agg(x.meter_no) from (select m.meter_no from m where m.state = 'not_found' order by m.idx limit 20) x), '[]'::json))
  );
end $$;
revoke execute on function private.preview_hexing_result(jsonb) from public, anon;
grant execute on function private.preview_hexing_result(jsonb) to authenticated;
create or replace function public.preview_hexing_result(p_rows jsonb)
returns json language sql stable security invoker set search_path = '' as $$ select private.preview_hexing_result(p_rows) $$;
revoke execute on function public.preview_hexing_result(jsonb) from public, anon;
grant execute on function public.preview_hexing_result(jsonb) to authenticated;

-- A file is "done" once every meter in it has a live result; back to "waiting" if not (after an undo).
create or replace function private.hexing_file_done_sync()
returns void language sql security definer set search_path = '' as $$
  with full_files as (
    select f.id from public.hexing_files f
    where f.status in ('waiting', 'done')
      and not exists (select 1 from public.hexing_file_meters m where m.file_id = f.id
        and not exists (select 1 from private.hexing_live_results() r where r.file_id = f.id and r.installation_id = m.installation_id)))
  update public.hexing_files f set status = case when f.id in (select id from full_files) then 'done' else 'waiting' end
  where f.status in ('waiting', 'done')
    and f.status is distinct from case when f.id in (select id from full_files) then 'done' else 'waiting' end
$$;
revoke execute on function private.hexing_file_done_sync() from public, anon, authenticated;

-- Save it. The same browser id twice gives back the same upload.
create or replace function private.save_hexing_result(p_file_name text, p_client uuid, p_columns jsonb, p_rows jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_reg int; v_ref int; v_same int; v_ign int; v_n int;
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room uploads HEXING''s result.'; end if;
  if p_client is null then raise exception 'Missing client id.'; end if;
  select x.id into v_id from public.hexing_imports x where x.client_id = p_client;
  if found then return (select row_to_json(x) from public.hexing_imports x where x.id = v_id); end if;
  perform private.hexing_check_rows(p_rows);
  perform pg_advisory_xact_lock(hashtext('public.hexing_files'));
  select x.id into v_id from public.hexing_imports x where x.client_id = p_client;
  if found then return (select row_to_json(x) from public.hexing_imports x where x.id = v_id); end if;

  select count(distinct m.installation_id) filter (where m.state = 'new' and m.ok), count(distinct m.installation_id) filter (where m.state = 'new' and not m.ok),
         count(*) filter (where m.state = 'same'), count(*) filter (where m.state = 'not_found'), count(*)
    into v_reg, v_ref, v_same, v_ign, v_n from private.hexing_match(p_rows) m;
  if v_reg + v_ref = 0 then raise exception 'Nothing new: no meter number matches a sent file, or this result is already saved.'; end if;

  insert into public.hexing_imports (file_name, made_by, row_count, registered, refused, same, ignored, columns, client_id)
  values (left(coalesce(nullif(btrim(p_file_name), ''), 'result'), 200), (select auth.uid()), v_n, v_reg, v_ref, v_same, v_ign, p_columns, p_client)
  returning id into v_id;
  -- one result per meter (if a meter is twice in the file, its last row counts)
  insert into public.hexing_results (import_id, file_id, installation_id, result, message, raw)
  select distinct on (m.installation_id) v_id, m.file_id, m.installation_id, case when m.ok then 'registered' else 'refused' end, m.message, p_rows -> m.idx -> 'raw'
  from private.hexing_match(p_rows) m where m.state = 'new' order by m.installation_id, m.idx desc;
  perform private.hexing_file_done_sync();
  return (select row_to_json(x) from public.hexing_imports x where x.id = v_id);
end $$;
revoke execute on function private.save_hexing_result(text, uuid, jsonb, jsonb) from public, anon;
grant execute on function private.save_hexing_result(text, uuid, jsonb, jsonb) to authenticated;
create or replace function public.save_hexing_result(p_file_name text, p_client uuid, p_columns jsonb, p_rows jsonb)
returns json language sql security invoker set search_path = '' as $$ select private.save_hexing_result(p_file_name, p_client, p_columns, p_rows) $$;
revoke execute on function public.save_hexing_result(text, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_hexing_result(text, uuid, jsonb, jsonb) to authenticated;

-- 8. Undo an upload (wrong file, say): only with a reason. Its results stop counting; nothing is deleted.
create or replace function private.undo_hexing_result(p_id uuid, p_reason text)
returns json language plpgsql security definer set search_path = '' as $$
declare v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room undoes HEXING''s result.'; end if;
  if v_reason = '' then raise exception 'Write why the result is undone.'; end if;
  if length(v_reason) > 300 then raise exception 'The reason is too long (300 letters at most).'; end if;
  perform pg_advisory_xact_lock(hashtext('public.hexing_files'));
  update public.hexing_imports set undone_by = (select auth.uid()), undone_at = now(), undo_reason = v_reason
  where id = p_id and undone_at is null;
  if not found then raise exception 'This result is already undone.'; end if;
  perform private.hexing_file_done_sync();
  return (select row_to_json(x) from public.hexing_imports x where x.id = p_id);
end $$;
revoke execute on function private.undo_hexing_result(uuid, text) from public, anon;
grant execute on function private.undo_hexing_result(uuid, text) to authenticated;
create or replace function public.undo_hexing_result(p_id uuid, p_reason text)
returns json language sql security invoker set search_path = '' as $$ select private.undo_hexing_result(p_id, p_reason) $$;
revoke execute on function public.undo_hexing_result(uuid, text) from public, anon;
grant execute on function public.undo_hexing_result(uuid, text) to authenticated;
