-- Phase 27: meter stock (design docs/artifacts/phase-27-meter-stock.html, approved 2026-12-12).
-- Additive: installations and the mini form are only read. Each smart meter is followed by its number: received into
-- the warehouse, issued to a team, returned (from a team, or removed from a house), or damaged. "Installed" is not
-- stored: a meter is installed while an installation record carries its number (any review state) and it was not
-- returned from that house. Every movement is a batch SM-0001… with one row per meter; nothing is deleted (an undo
-- writes reversing rows). The admin and the planner record movements; manager, office and control room read.

create sequence if not exists private.stock_batch_seq;

-- 1. The meters in the stock records. status: warehouse, team (with "team"), damaged, or void (a receipt undone).
create table public.stock_meters (
  serial text primary key check (serial ~ '^[0-9]{5,20}$'),
  status text not null check (status in ('warehouse', 'team', 'damaged', 'void')),
  team text,
  removed_installation uuid references public.installations(id),
  updated_at timestamptz not null default now(),
  check (status <> 'team' or team is not null),
  check (status <> 'warehouse' or team is null)
);
create index stock_meters_status_idx on public.stock_meters (status, team);
create index stock_meters_removed_idx on public.stock_meters (removed_installation);

-- 2. Each movement (a batch of meters) and each meter in it.
create table public.stock_batches (
  id bigint generated always as identity primary key,
  code text not null unique,
  kind text not null check (kind in ('receive', 'issue', 'return', 'damage')),
  team text,
  note text check (note is null or length(note) <= 500),
  meter_count integer not null check (meter_count > 0),
  by_user uuid references auth.users(id) on delete set null,
  at timestamptz not null default now(),
  client_id uuid not null unique,
  undone_by uuid references auth.users(id) on delete set null,
  undone_at timestamptz,
  undo_reason text check (undo_reason is null or length(undo_reason) <= 500)
);
create index stock_batches_at_idx on public.stock_batches (at desc);
create index stock_batches_by_idx on public.stock_batches (by_user);
create index stock_batches_undone_by_idx on public.stock_batches (undone_by);

create table public.stock_moves (
  id bigint generated always as identity primary key,
  batch_id bigint not null references public.stock_batches(id),
  serial text not null references public.stock_meters(serial),
  from_status text check (from_status in ('warehouse', 'team', 'damaged', 'void', 'installed')),
  from_team text,
  to_status text not null check (to_status in ('warehouse', 'team', 'damaged', 'void')),
  to_team text,
  installation_id uuid references public.installations(id),
  undo boolean not null default false,
  at timestamptz not null default now()
);
create index stock_moves_serial_idx on public.stock_moves (serial, id);
create index stock_moves_batch_idx on public.stock_moves (batch_id);
create index stock_moves_installation_idx on public.stock_moves (installation_id);

alter table public.stock_meters enable row level security;
alter table public.stock_batches enable row level security;
alter table public.stock_moves enable row level security;
revoke all on public.stock_meters, public.stock_batches, public.stock_moves from anon, authenticated;
grant select on public.stock_meters, public.stock_batches, public.stock_moves to authenticated;
create policy "stock meters read" on public.stock_meters for select to authenticated
  using ((select private.has_role('admin', 'planner', 'manager', 'office', 'control')));
create policy "stock batches read" on public.stock_batches for select to authenticated
  using ((select private.has_role('admin', 'planner', 'manager', 'office', 'control')));
create policy "stock moves read" on public.stock_moves for select to authenticated
  using ((select private.has_role('admin', 'planner', 'manager', 'office', 'control')));

-- 3. The installation carrying each meter number (the newest if a number was typed twice).
create or replace function private.stock_installed()
returns table (serial text, installation_id uuid, task_id text, team text, customer_name text, installed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (btrim(i.new_serial)) btrim(i.new_serial), i.id, i.task_id, i.team, i.customer_name, coalesce(i.captured_at, i.submitted_at)
  from public.installations i
  where i.new_serial is not null and btrim(i.new_serial) <> ''
  order by btrim(i.new_serial), i.submitted_at desc nulls last, i.id
$$;
revoke execute on function private.stock_installed() from public, anon, authenticated;

-- 4. Check a list of numbers for one kind of movement: one row per distinct number, ok or why not.
--    why: bad_number, exists (receive), not_found, installed, not_in_warehouse, not_with_team, damaged.
create or replace function private.stock_rows(p_kind text, p_team text, p_serials text[])
returns table (serial text, ok boolean, why text, cur_status text, cur_team text, installation_id uuid, task_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  return query
  with req as (select distinct btrim(x) as s from unnest(coalesce(p_serials, '{}'::text[])) x where btrim(coalesce(x, '')) <> ''),
  cur as (
    select r.s, m.status as st, m.team as tm, ins.installation_id as inst, ins.task_id as task,
           (ins.installation_id is not null and ins.installation_id is distinct from m.removed_installation) as installed
    from req r
    left join public.stock_meters m on m.serial = r.s and m.status <> 'void'
    left join private.stock_installed() ins on ins.serial = r.s
  )
  select c.s,
    w.why is null,
    w.why,
    case when c.st is null then null when c.installed then 'installed' else c.st end,
    c.tm, c.inst, c.task
  from cur c
  cross join lateral (select case
    when c.s !~ '^[0-9]{5,20}$' then 'bad_number'
    when p_kind = 'receive' then case when c.st is not null then 'exists' end
    when c.st is null then 'not_found'
    when c.st = 'damaged' then 'damaged'
    when p_kind = 'issue' then case when c.installed then 'installed' when c.st <> 'warehouse' then 'not_in_warehouse' end
    when p_kind = 'return' then case when c.installed or c.st = 'team' then null else 'not_with_team' end
    when p_kind = 'damage' then case when c.installed then 'installed' end
  end as why) w
  order by c.s;
end $$;
revoke execute on function private.stock_rows(text, text, text[]) from public, anon, authenticated;

create or replace function private.stock_guard(p_kind text, p_team text, p_serials text[])
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin', 'planner') then raise exception 'Only the admin and the planner record stock movements.'; end if;
  if p_kind is null or p_kind not in ('receive', 'issue', 'return', 'damage') then raise exception 'Choose the kind of movement.'; end if;
  if coalesce(cardinality(p_serials), 0) = 0 then raise exception 'Enter at least one meter number.'; end if;
  if cardinality(p_serials) > 3000 then raise exception 'Three thousand meters at most in one movement.'; end if;
  if p_kind = 'issue' and not exists (select 1 from public.lookup_options o where o.kind = 'team' and o.active and o.value = p_team) then
    raise exception 'Choose the team.';
  end if;
end $$;
revoke execute on function private.stock_guard(text, text, text[]) from public, anon, authenticated;

-- The check shown before saving.
create or replace function private.stock_check(p_kind text, p_team text, p_serials text[])
returns table (serial text, ok boolean, why text, cur_status text, cur_team text, installation_id uuid, task_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.stock_guard(p_kind, p_team, p_serials);
  return query select * from private.stock_rows(p_kind, p_team, p_serials);
end $$;

-- 5. Save a movement: only the numbers that pass the check. Same client id twice = the same movement.
create or replace function private.stock_move(p_kind text, p_team text, p_serials text[], p_note text, p_client uuid)
returns public.stock_batches language plpgsql security definer set search_path = '' as $$
declare v_b public.stock_batches; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_n integer;
begin
  perform private.stock_guard(p_kind, p_team, p_serials);
  if p_client is null then raise exception 'Missing request id.'; end if;
  select * into v_b from public.stock_batches where client_id = p_client;
  if found then return v_b; end if;
  if p_kind in ('return', 'damage') and v_note is null then raise exception 'Write the reason.'; end if;
  if length(v_note) > 500 then raise exception 'The text is too long (500 letters at most).'; end if;
  perform pg_advisory_xact_lock(hashtext('stock'));
  drop table if exists pg_temp.stock_ok;
  create temp table stock_ok on commit drop as
    select r.*, (select m.status from public.stock_meters m where m.serial = r.serial) as prev
    from private.stock_rows(p_kind, p_team, p_serials) r where r.ok;
  select count(*) into v_n from pg_temp.stock_ok;
  if v_n = 0 then raise exception 'No meter in the list can be moved.'; end if;
  insert into public.stock_batches (code, kind, team, note, meter_count, by_user, client_id)
  values ('SM-' || lpad(nextval('private.stock_batch_seq')::text, 4, '0'), p_kind, case when p_kind = 'issue' then p_team end, v_note, v_n,
          (select auth.uid()), p_client)
  returning * into v_b;
  if p_kind = 'receive' then
    insert into public.stock_meters (serial, status) select o.serial, 'warehouse' from pg_temp.stock_ok o
    on conflict (serial) do update set status = 'warehouse', team = null, removed_installation = null, updated_at = now();
    insert into public.stock_moves (batch_id, serial, from_status, to_status)
    select v_b.id, o.serial, o.prev, 'warehouse' from pg_temp.stock_ok o;
  else
    insert into public.stock_moves (batch_id, serial, from_status, from_team, to_status, to_team, installation_id)
    select v_b.id, o.serial, o.cur_status, case when o.cur_status = 'team' then o.cur_team end,
      case p_kind when 'issue' then 'team' when 'return' then 'warehouse' else 'damaged' end,
      case when p_kind = 'issue' then p_team when p_kind = 'damage' and o.cur_status = 'team' then o.cur_team end,
      case when o.cur_status = 'installed' then o.installation_id end
    from pg_temp.stock_ok o;
    update public.stock_meters m set
      status = case p_kind when 'issue' then 'team' when 'return' then 'warehouse' else 'damaged' end,
      team = case when p_kind = 'issue' then p_team when p_kind = 'damage' and o.cur_status = 'team' then o.cur_team end,
      removed_installation = case when o.cur_status = 'installed' then o.installation_id else m.removed_installation end,
      updated_at = now()
    from pg_temp.stock_ok o where m.serial = o.serial;
  end if;
  return v_b;
end $$;

-- 6. Undo a movement with a reason, while none of its meters moved since (and none was installed since an issue).
create or replace function private.undo_stock_batch(p_batch bigint, p_reason text)
returns public.stock_batches language plpgsql security definer set search_path = '' as $$
declare v_b public.stock_batches; v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.has_role('admin', 'planner') then raise exception 'Only the admin and the planner record stock movements.'; end if;
  if v_reason = '' then raise exception 'Write why the movement is undone.'; end if;
  if length(v_reason) > 500 then raise exception 'The text is too long (500 letters at most).'; end if;
  perform pg_advisory_xact_lock(hashtext('stock'));
  select * into v_b from public.stock_batches where id = p_batch for update;
  if not found then raise exception 'Movement not found.'; end if;
  if v_b.undone_at is not null then raise exception 'This movement was already undone.'; end if;
  if exists (select 1 from public.stock_moves m where m.batch_id = p_batch
             and exists (select 1 from public.stock_moves l join public.stock_batches lb on lb.id = l.batch_id
                         where l.serial = m.serial and l.id > m.id and lb.undone_at is null)) then
    raise exception 'A meter of this movement moved since; undo the later movement first.';
  end if;
  if v_b.kind = 'issue' and exists (
      select 1 from public.stock_moves m join private.stock_installed() i on i.serial = m.serial
      join public.stock_meters s on s.serial = m.serial
      where m.batch_id = p_batch and i.installation_id is distinct from s.removed_installation) then
    raise exception 'A meter of this movement is installed now.';
  end if;
  insert into public.stock_moves (batch_id, serial, from_status, from_team, to_status, to_team, installation_id, undo)
  select p_batch, m.serial, m.to_status, m.to_team,
    case when m.from_status is null or m.from_status = 'void' then 'void' when m.from_status = 'installed' then 'warehouse' else m.from_status end,
    case when m.from_status = 'team' then m.from_team end, m.installation_id, true
  from public.stock_moves m where m.batch_id = p_batch and not m.undo;
  update public.stock_meters s set
    status = case when m.from_status is null or m.from_status = 'void' then 'void' when m.from_status = 'installed' then 'warehouse' else m.from_status end,
    team = case when m.from_status = 'team' then m.from_team end,
    removed_installation = case when m.from_status = 'installed' then null else s.removed_installation end,
    updated_at = now()
  from public.stock_moves m where m.batch_id = p_batch and not m.undo and s.serial = m.serial;
  update public.stock_batches set undone_by = (select auth.uid()), undone_at = now(), undo_reason = v_reason where id = p_batch returning * into v_b;
  return v_b;
end $$;

-- 7. Reading: every meter (in the records, or installed without a record), a meter's history, and each team.
create or replace function private.stock_list()
returns table (serial text, status text, in_stock boolean, team text, installation_id uuid, task_id text, inst_team text,
               customer_name text, installed_at timestamptz, issued_team text, issued_at timestamptz,
               last_code text, last_kind text, last_at timestamptz, last_note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin', 'planner', 'manager', 'office', 'control') then raise exception 'Not allowed.'; end if;
  return query
  with ins as (select * from private.stock_installed())
  select m.serial,
    case when i.installation_id is not null and i.installation_id is distinct from m.removed_installation then 'installed' else m.status end,
    true, m.team, i.installation_id, i.task_id, i.team, i.customer_name, i.installed_at,
    iss.team, iss.at, lst.code, lst.kind, lst.at, lst.note
  from public.stock_meters m
  left join ins i on i.serial = m.serial
  left join lateral (select b.team, b.at from public.stock_moves x join public.stock_batches b on b.id = x.batch_id
                     where x.serial = m.serial and b.kind = 'issue' and b.undone_at is null and not x.undo order by x.id desc limit 1) iss on true
  left join lateral (select b.code, b.kind, x.at, b.note from public.stock_moves x join public.stock_batches b on b.id = x.batch_id
                     where x.serial = m.serial and b.undone_at is null and not x.undo order by x.id desc limit 1) lst on true
  where m.status <> 'void'
  union all
  select i.serial, 'installed', false, null, i.installation_id, i.task_id, i.team, i.customer_name, i.installed_at,
    null, null, null, null, null, null
  from ins i
  where not exists (select 1 from public.stock_meters m where m.serial = i.serial and m.status <> 'void')
  order by 1;
end $$;

create or replace function private.stock_history(p_serial text)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin', 'planner', 'manager', 'office', 'control') then raise exception 'Not allowed.'; end if;
  return coalesce((
    select json_agg(e order by e.at desc, e.ord desc) from (
      select x.at, x.id as ord, b.code, b.kind, x.undo, x.from_status, x.from_team, x.to_status, x.to_team, x.installation_id,
             case when x.undo then b.undo_reason else b.note end as note, case when x.undo then b.undone_by else b.by_user end as by_user
      from public.stock_moves x join public.stock_batches b on b.id = x.batch_id where x.serial = btrim(p_serial)
      union all
      select i.installed_at, 0, i.task_id, 'installed', false, null, null, 'installed', i.team, i.installation_id, i.customer_name, null
      from private.stock_installed() i where i.serial = btrim(p_serial)
    ) e), '[]'::json);
end $$;

create or replace function private.stock_teams()
returns table (team text, issued integer, installed integer, with_now integer, returned integer, damaged integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin', 'planner', 'manager', 'office', 'control') then raise exception 'Not allowed.'; end if;
  return query
  with mv as (select x.serial, x.from_status, x.from_team, b.kind, b.team as bteam
              from public.stock_moves x join public.stock_batches b on b.id = x.batch_id where b.undone_at is null and not x.undo),
  ins as (select i.* from private.stock_installed() i join public.stock_meters m on m.serial = i.serial
          where m.status <> 'void' and i.installation_id is distinct from m.removed_installation),
  teams as (select o.value as t from public.lookup_options o where o.kind = 'team'
            union select m.team from public.stock_meters m where m.team is not null
            union select bteam from mv where bteam is not null)
  select t.t,
    (select count(distinct mv.serial) from mv where mv.kind = 'issue' and mv.bteam = t.t)::integer,
    (select count(*) from ins where ins.team = t.t)::integer,
    (select count(*) from public.stock_meters m where m.status = 'team' and m.team = t.t
       and not exists (select 1 from ins where ins.serial = m.serial))::integer,
    (select count(*) from mv where mv.kind = 'return' and mv.from_team = t.t)::integer,
    (select count(*) from mv where mv.kind = 'damage' and mv.from_team = t.t)::integer
  from teams t order by t.t;
end $$;

-- Who may call: everyone signed in reaches the private function through its public wrapper; each function checks the role.
revoke execute on function private.stock_check(text, text, text[]) from public, anon;
grant execute on function private.stock_check(text, text, text[]) to authenticated;
create or replace function public.stock_check(p_kind text, p_team text, p_serials text[])
returns table (serial text, ok boolean, why text, cur_status text, cur_team text, installation_id uuid, task_id text)
language sql stable security invoker set search_path = '' as $$ select * from private.stock_check(p_kind, p_team, p_serials) $$;
revoke execute on function public.stock_check(text, text, text[]) from public, anon;
grant execute on function public.stock_check(text, text, text[]) to authenticated;

revoke execute on function private.stock_move(text, text, text[], text, uuid) from public, anon;
grant execute on function private.stock_move(text, text, text[], text, uuid) to authenticated;
create or replace function public.stock_move(p_kind text, p_team text, p_serials text[], p_note text, p_client uuid)
returns public.stock_batches language sql security invoker set search_path = '' as $$ select * from private.stock_move(p_kind, p_team, p_serials, p_note, p_client) $$;
revoke execute on function public.stock_move(text, text, text[], text, uuid) from public, anon;
grant execute on function public.stock_move(text, text, text[], text, uuid) to authenticated;

revoke execute on function private.undo_stock_batch(bigint, text) from public, anon;
grant execute on function private.undo_stock_batch(bigint, text) to authenticated;
create or replace function public.undo_stock_batch(p_batch bigint, p_reason text)
returns public.stock_batches language sql security invoker set search_path = '' as $$ select * from private.undo_stock_batch(p_batch, p_reason) $$;
revoke execute on function public.undo_stock_batch(bigint, text) from public, anon;
grant execute on function public.undo_stock_batch(bigint, text) to authenticated;

revoke execute on function private.stock_list() from public, anon;
grant execute on function private.stock_list() to authenticated;
create or replace function public.stock_list()
returns table (serial text, status text, in_stock boolean, team text, installation_id uuid, task_id text, inst_team text,
               customer_name text, installed_at timestamptz, issued_team text, issued_at timestamptz,
               last_code text, last_kind text, last_at timestamptz, last_note text)
language sql stable security invoker set search_path = '' as $$ select * from private.stock_list() $$;
revoke execute on function public.stock_list() from public, anon;
grant execute on function public.stock_list() to authenticated;

revoke execute on function private.stock_history(text) from public, anon;
grant execute on function private.stock_history(text) to authenticated;
create or replace function public.stock_history(p_serial text)
returns json language sql stable security invoker set search_path = '' as $$ select private.stock_history(p_serial) $$;
revoke execute on function public.stock_history(text) from public, anon;
grant execute on function public.stock_history(text) to authenticated;

revoke execute on function private.stock_teams() from public, anon;
grant execute on function private.stock_teams() to authenticated;
create or replace function public.stock_teams()
returns table (team text, issued integer, installed integer, with_now integer, returned integer, damaged integer)
language sql stable security invoker set search_path = '' as $$ select * from private.stock_teams() $$;
revoke execute on function public.stock_teams() from public, anon;
grant execute on function public.stock_teams() to authenticated;
