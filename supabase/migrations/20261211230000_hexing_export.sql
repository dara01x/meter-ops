-- Phase 21: HEXING file (design docs/artifacts/phase-21-hexing-export.html, approved 2026-12-11).
-- Additive only. Nothing in installations or the mini form changes: the meters are only read, through the
-- functions below. Encroachment meters are left out for now (no account number; Dara's choice).

-- 1. The files made, and the meters in each (a copy of every row as it was sent). Nothing is deleted.
create sequence private.hexing_file_seq;

create table public.hexing_files (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                                  -- HX-0001
  made_by uuid references auth.users(id) on delete set null,
  made_at timestamptz not null default now(),
  meter_count int not null check (meter_count > 0),
  status text not null default 'waiting' check (status in ('waiting', 'cancelled', 'done')),  -- done: phase 22
  cancelled_by uuid references auth.users(id) on delete set null,
  cancelled_at timestamptz,
  cancel_reason text,
  client_id uuid not null unique,                             -- the browser's id: a double click makes one file
  check ((status = 'cancelled') = (cancelled_at is not null and cancel_reason is not null))
);
create index hexing_files_made_by_idx on public.hexing_files (made_by);
create index hexing_files_cancelled_by_idx on public.hexing_files (cancelled_by);

create table public.hexing_file_meters (
  file_id uuid not null references public.hexing_files(id),
  installation_id uuid not null references public.installations(id),
  row jsonb not null,                                          -- the Excel row as sent
  primary key (file_id, installation_id)
);
create index hexing_file_meters_installation_idx on public.hexing_file_meters (installation_id);

alter table public.hexing_files enable row level security;
alter table public.hexing_file_meters enable row level security;
revoke all on public.hexing_files, public.hexing_file_meters from anon, authenticated;
grant select on public.hexing_files, public.hexing_file_meters to authenticated;
create policy "hexing files read" on public.hexing_files for select to authenticated
  using ((select private.has_role('control', 'admin', 'office', 'engineer', 'manager')));
create policy "hexing file meters read" on public.hexing_file_meters for select to authenticated
  using ((select private.has_role('control', 'admin', 'office', 'engineer', 'manager')));

-- 2. One meter as an Excel row. Keys are stable; the app turns them into HEXING's headings.
create or replace function private.hexing_row(i public.installations)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'meter_no', i.new_serial, 'meter_type', i.meter_type, 'account_no', i.customer_account,
    'customer_name', i.customer_name, 'area', i.area, 'feeder', i.feeder, 'transformer', i.transformer,
    'latitude', i.latitude, 'longitude', i.longitude,
    'install_date', to_char((coalesce(i.captured_at, i.submitted_at) at time zone 'Asia/Baghdad')::date, 'YYYY-MM-DD'),
    'installation_no', i.task_id, 'old_meter_no', i.old_serial, 'old_reading', i.old_reading, 'new_reading', i.new_reading)
$$;
revoke execute on function private.hexing_row(public.installations) from public, anon, authenticated;

-- Same as sent? Only the keys that were sent are compared, so adding a column later flags nothing.
create or replace function private.hexing_same(sent jsonb, now_row jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select not exists (select 1 from jsonb_each(sent) e where now_row -> e.key is distinct from e.value)
$$;
revoke execute on function private.hexing_same(jsonb, jsonb) from public, anon, authenticated;

-- 3. Meters ready to send: accepted, not encroachment, and never sent in a file still in force,
--    or changed since the last such file (changed_from = that file's code).
create or replace function private.hexing_ready_rows()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text,
               meter_type text, reviewed_at timestamptz, changed_from text)
language sql stable security definer set search_path = '' as $$
  with last as (
    select distinct on (m.installation_id) m.installation_id, m.row, f.code
    from public.hexing_file_meters m join public.hexing_files f on f.id = m.file_id
    where f.status <> 'cancelled'
    order by m.installation_id, f.made_at desc)
  select i.id, i.task_id, i.customer_name, i.customer_account, i.new_serial, i.team, i.meter_type, i.reviewed_at, l.code
  from public.installations i left join last l on l.installation_id = i.id
  where i.status = 'approved' and not coalesce(i.is_encroachment, false)
    and (l.installation_id is null or not private.hexing_same(l.row, private.hexing_row(i)))
  order by i.reviewed_at nulls first, i.submitted_at, i.id
$$;
revoke execute on function private.hexing_ready_rows() from public, anon, authenticated;

create or replace function private.hexing_ready()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text,
               meter_type text, reviewed_at timestamptz, changed_from text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room makes HEXING files.'; end if;
  return query select * from private.hexing_ready_rows();
end $$;
revoke execute on function private.hexing_ready() from public, anon;
grant execute on function private.hexing_ready() to authenticated;
create or replace function public.hexing_ready()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text,
               meter_type text, reviewed_at timestamptz, changed_from text)
language sql stable security invoker set search_path = '' as $$ select * from private.hexing_ready() $$;
revoke execute on function public.hexing_ready() from public, anon;
grant execute on function public.hexing_ready() to authenticated;

-- 4. One file with its meters: state same / changed (edited since) / not_accepted (returned or reopened since).
create or replace function private.hexing_file_json(p_id uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'id', f.id, 'code', f.code, 'made_at', f.made_at, 'made_by', f.made_by, 'meter_count', f.meter_count,
    'status', f.status, 'cancelled_by', f.cancelled_by, 'cancelled_at', f.cancelled_at, 'cancel_reason', f.cancel_reason,
    'meters', coalesce((
      select json_agg(json_build_object(
        'installation_id', m.installation_id, 'team', i.team, 'row', m.row,
        'state', case when i.status <> 'approved' then 'not_accepted'
                      when private.hexing_same(m.row, private.hexing_row(i)) then 'same' else 'changed' end)
        order by m.row ->> 'installation_no')
      from public.hexing_file_meters m join public.installations i on i.id = m.installation_id
      where m.file_id = f.id), '[]'::json))
  from public.hexing_files f where f.id = p_id
$$;
revoke execute on function private.hexing_file_json(uuid) from public, anon, authenticated;

create or replace function private.hexing_file(p_id uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'office', 'engineer', 'manager') then raise exception 'Not allowed.'; end if;
  return private.hexing_file_json(p_id);
end $$;
revoke execute on function private.hexing_file(uuid) from public, anon;
grant execute on function private.hexing_file(uuid) to authenticated;
create or replace function public.hexing_file(p_id uuid)
returns json language sql stable security invoker set search_path = '' as $$ select private.hexing_file(p_id) $$;
revoke execute on function public.hexing_file(uuid) from public, anon;
grant execute on function public.hexing_file(uuid) to authenticated;

-- 5. The list of files, newest first, with how many of their meters changed since.
create or replace function private.hexing_files_list()
returns table (id uuid, code text, made_at timestamptz, made_by uuid, meter_count int, status text,
               cancelled_by uuid, cancelled_at timestamptz, cancel_reason text, changed int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('control', 'admin', 'office', 'engineer', 'manager') then raise exception 'Not allowed.'; end if;
  return query
    select f.id, f.code, f.made_at, f.made_by, f.meter_count, f.status, f.cancelled_by, f.cancelled_at, f.cancel_reason,
      case when f.status = 'cancelled' then 0 else (
        select count(*)::int from public.hexing_file_meters m join public.installations i on i.id = m.installation_id
        where m.file_id = f.id and (i.status <> 'approved' or not private.hexing_same(m.row, private.hexing_row(i)))) end
    from public.hexing_files f order by f.made_at desc;
end $$;
revoke execute on function private.hexing_files_list() from public, anon;
grant execute on function private.hexing_files_list() to authenticated;
create or replace function public.hexing_files_list()
returns table (id uuid, code text, made_at timestamptz, made_by uuid, meter_count int, status text,
               cancelled_by uuid, cancelled_at timestamptz, cancel_reason text, changed int)
language sql stable security invoker set search_path = '' as $$ select * from private.hexing_files_list() $$;
revoke execute on function public.hexing_files_list() from public, anon;
grant execute on function public.hexing_files_list() to authenticated;

-- 6. Make a file. The server checks again: every meter still ready, a meter number on each, none repeated.
--    The same browser id twice gives back the same file (a double click or a retry makes one file).
create or replace function private.make_hexing_file(p_ids uuid[], p_client uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid; v_ids uuid[]; v_bad text; v_n int;
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room makes HEXING files.'; end if;
  if p_client is null then raise exception 'Missing client id.'; end if;
  select f.id into v_id from public.hexing_files f where f.client_id = p_client;
  if found then return private.hexing_file_json(v_id); end if;

  select array_agg(distinct x) into v_ids from unnest(p_ids) x where x is not null;
  v_n := coalesce(cardinality(v_ids), 0);
  if v_n = 0 then raise exception 'Pick at least one meter.'; end if;
  if v_n > 5000 then raise exception 'Too many meters in one file (at most 5000).'; end if;

  -- One file at a time, so two people cannot put the same meter in two files.
  perform pg_advisory_xact_lock(hashtext('public.hexing_files'));
  select f.id into v_id from public.hexing_files f where f.client_id = p_client;
  if found then return private.hexing_file_json(v_id); end if;

  select string_agg(coalesce(i.task_id, x::text), ', ') into v_bad
  from unnest(v_ids) x left join public.installations i on i.id = x
  where x not in (select r.id from private.hexing_ready_rows() r);
  if v_bad is not null then raise exception 'Not ready any more: %', v_bad; end if;

  select string_agg(i.task_id, ', ') into v_bad from public.installations i
  where i.id = any(v_ids) and coalesce(btrim(i.new_serial), '') = '';
  if v_bad is not null then raise exception 'No meter number: %', v_bad; end if;

  select string_agg(s, ', ') into v_bad from (
    select btrim(i.new_serial) s from public.installations i where i.id = any(v_ids)
    group by btrim(i.new_serial) having count(*) > 1) d;
  if v_bad is not null then raise exception 'Meter number repeated: %', v_bad; end if;

  insert into public.hexing_files (code, made_by, meter_count, client_id)
  values ('HX-' || lpad(nextval('private.hexing_file_seq')::text, 4, '0'), (select auth.uid()), v_n, p_client)
  returning id into v_id;
  insert into public.hexing_file_meters (file_id, installation_id, row)
  select v_id, i.id, private.hexing_row(i) from public.installations i where i.id = any(v_ids);
  return private.hexing_file_json(v_id);
end $$;
revoke execute on function private.make_hexing_file(uuid[], uuid) from public, anon;
grant execute on function private.make_hexing_file(uuid[], uuid) to authenticated;
create or replace function public.make_hexing_file(p_ids uuid[], p_client uuid)
returns json language sql security invoker set search_path = '' as $$ select private.make_hexing_file(p_ids, p_client) $$;
revoke execute on function public.make_hexing_file(uuid[], uuid) from public, anon;
grant execute on function public.make_hexing_file(uuid[], uuid) to authenticated;

-- 7. Cancel a file (wrong upload, say): only with a reason, only while waiting for HEXING's result.
--    Its meters go back to Ready. The file stays on record.
create or replace function private.cancel_hexing_file(p_id uuid, p_reason text)
returns json language plpgsql security definer set search_path = '' as $$
declare v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.has_role('control', 'admin') then raise exception 'Only the control room cancels HEXING files.'; end if;
  if v_reason = '' then raise exception 'Write why the file is cancelled.'; end if;
  if length(v_reason) > 300 then raise exception 'The reason is too long (300 letters at most).'; end if;
  update public.hexing_files set status = 'cancelled', cancelled_by = (select auth.uid()), cancelled_at = now(), cancel_reason = v_reason
  where id = p_id and status = 'waiting';
  if not found then raise exception 'Only a file waiting for HEXING''s result can be cancelled.'; end if;
  return private.hexing_file_json(p_id);
end $$;
revoke execute on function private.cancel_hexing_file(uuid, text) from public, anon;
grant execute on function private.cancel_hexing_file(uuid, text) to authenticated;
create or replace function public.cancel_hexing_file(p_id uuid, p_reason text)
returns json language sql security invoker set search_path = '' as $$ select private.cancel_hexing_file(p_id, p_reason) $$;
revoke execute on function public.cancel_hexing_file(uuid, text) from public, anon;
grant execute on function public.cancel_hexing_file(uuid, text) to authenticated;
