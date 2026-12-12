-- Phase 24: last-updated time, the "outdated" mark and the meters map (design docs/artifacts/phase-24-control-room-map.html,
-- approved 2026-12-12). Additive for the mini form: installations and the mini form are only read.
-- New: one settings row (the "outdated" limit in days) with a log of its changes. The Meters list gains updated_at and
-- outdated. The map uses the GPS already returned (latitude, longitude): no new data.

-- 1. The limit: one row for the whole company. Changed only through set_outdated_days (logged).
create table public.control_settings (
  id boolean primary key default true check (id),
  outdated_days integer not null default 3 check (outdated_days between 1 and 60),
  changed_by uuid references public.profiles (id),
  changed_at timestamptz
);
insert into public.control_settings (id, outdated_days) values (true, 3) on conflict (id) do nothing;

create table public.control_setting_changes (
  id bigint generated always as identity primary key,
  setting text not null check (setting in ('outdated_days')),
  old_value integer,
  new_value integer not null,
  changed_by uuid not null references public.profiles (id),
  changed_at timestamptz not null default now()
);
create index control_setting_changes_by_idx on public.control_setting_changes (changed_by);
create index control_settings_by_idx on public.control_settings (changed_by);

alter table public.control_settings enable row level security;
alter table public.control_setting_changes enable row level security;
revoke all on public.control_settings, public.control_setting_changes from anon, authenticated;
grant select on public.control_settings, public.control_setting_changes to authenticated;
create policy "control settings read" on public.control_settings for select to authenticated
  using ((select private.has_role('control', 'admin', 'office', 'engineer', 'manager')));
create policy "control setting changes read" on public.control_setting_changes for select to authenticated
  using ((select private.has_role('control', 'admin', 'office', 'engineer', 'manager')));

create or replace function private.set_outdated_days(p_days integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_old integer;
begin
  if not private.has_role('control', 'admin') then raise exception 'Not allowed.'; end if;
  if p_days is null or p_days < 1 or p_days > 60 then raise exception 'Choose 1 to 60 days.'; end if;
  select s.outdated_days into v_old from public.control_settings s where s.id for update;
  if v_old = p_days then return p_days; end if;
  update public.control_settings set outdated_days = p_days, changed_by = auth.uid(), changed_at = now() where id;
  insert into public.control_setting_changes (setting, old_value, new_value, changed_by) values ('outdated_days', v_old, p_days, auth.uid());
  return p_days;
end $$;
revoke execute on function private.set_outdated_days(integer) from public, anon;
grant execute on function private.set_outdated_days(integer) to authenticated;
create or replace function public.set_outdated_days(p_days integer)
returns integer language sql security invoker set search_path = '' as $$ select private.set_outdated_days(p_days) $$;
revoke execute on function public.set_outdated_days(integer) from public, anon;
grant execute on function public.set_outdated_days(integer) to authenticated;

-- 2. The Meters list gains updated_at (newest change in any of the four statuses) and outdated.
-- Outdated = registered in HEXING, and the last communication check (or the registration if never checked) is older
-- than the limit. The return type changes, so the function is dropped and made again (only the Meters page uses it).
drop function if exists public.control_meters();
drop function if exists private.control_meters();
create function private.control_meters()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text, area text,
               feeder text, transformer text, meter_type text, is_encroachment boolean, latitude double precision,
               longitude double precision, reviewed_at timestamptz, reviewed_by uuid,
               hexing text, hexing_file text, hexing_at timestamptz, hexing_msg text,
               comm boolean, comm_at timestamptz, comm_seen_at timestamptz, comm_hand boolean,
               issue_id bigint, issue_reason text, issue_note text, issue_at timestamptz, issue_by uuid,
               updated_at timestamptz, outdated boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_days integer;
begin
  if not private.has_role('control', 'admin', 'office', 'engineer', 'manager') then raise exception 'Not allowed.'; end if;
  select coalesce((select s.outdated_days from public.control_settings s where s.id), 3) into v_days;
  return query
    with iss as (
      select y.installation_id, max(greatest(y.opened_at, coalesce(y.closed_at, y.opened_at))) as at
      from public.meter_issues y group by y.installation_id)
    select i.id, i.task_id, i.customer_name, i.customer_account, i.new_serial, i.team, i.area, i.feeder, i.transformer,
      i.meter_type, coalesce(i.is_encroachment, false), i.latitude, i.longitude, i.reviewed_at, i.reviewed_by,
      coalesce(h.state, 'not_sent'), h.file_code, h.at, h.message,
      c.communicating, c.made_at, c.seen_at, c.report_id is null and c.installation_id is not null,
      x.id, x.reason, x.note, x.opened_at, x.opened_by,
      greatest(i.reviewed_at, h.at, c.made_at, iss.at),
      coalesce(h.state = 'registered' and coalesce(c.made_at, h.at) < now() - make_interval(days => v_days), false)
    from public.installations i
    left join private.meter_hexing_live() h on h.installation_id = i.id
    left join private.meter_comm_live() c on c.installation_id = i.id
    left join public.meter_issues x on x.installation_id = i.id and x.closed_at is null
    left join iss on iss.installation_id = i.id
    where i.status = 'approved'
    order by i.reviewed_at desc nulls last, i.id;
end $$;
revoke execute on function private.control_meters() from public, anon;
grant execute on function private.control_meters() to authenticated;
create function public.control_meters()
returns table (id uuid, task_id text, customer_name text, customer_account text, new_serial text, team text, area text,
               feeder text, transformer text, meter_type text, is_encroachment boolean, latitude double precision,
               longitude double precision, reviewed_at timestamptz, reviewed_by uuid,
               hexing text, hexing_file text, hexing_at timestamptz, hexing_msg text,
               comm boolean, comm_at timestamptz, comm_seen_at timestamptz, comm_hand boolean,
               issue_id bigint, issue_reason text, issue_note text, issue_at timestamptz, issue_by uuid,
               updated_at timestamptz, outdated boolean)
language sql stable security invoker set search_path = '' as $$ select * from private.control_meters() $$;
revoke execute on function public.control_meters() from public, anon;
grant execute on function public.control_meters() to authenticated;
