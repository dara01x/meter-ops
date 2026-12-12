-- Phase 28: dashboards 1 (design docs/artifacts/phase-28-dashboards.html, approved 2026-12-12).
-- Read only, no new tables: two functions count the figures of a period (Iraq days, both ends included; null = open)
-- and a team (null = all) from the installation records (the mini form's included), the review history, HEXING,
-- communication, technical issues, tickets, tasks and stock. Nothing is changed. The manager, the admin and the planner read.

-- 1. Who may read, and a sane period.
create or replace function private.dash_guard(p_from date, p_to date)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin', 'manager', 'planner') then raise exception 'Not allowed.'; end if;
  if p_from is not null and p_to is not null and p_from > p_to then raise exception 'The start date is after the end date.'; end if;
end $$;
revoke execute on function private.dash_guard(date, date) from public, anon, authenticated;

-- 2. The installations of the period and team with their statuses now. The day and the minute of the day are the
--    installation's time (the phone's capture time, else the sending time) in Iraq.
create or replace function private.dash_rows(p_from date, p_to date, p_team text)
returns table (id uuid, task_id text, new_serial text, team text, technician text, feeder text, status text,
               day date, mins integer, submitted_at timestamptz, hexing text, hexing_at timestamptz, comm boolean,
               comm_at timestamptz, issue_open boolean, ever_returned boolean)
language sql stable security definer set search_path = '' as $$
  with base as (
    select i.*, coalesce(i.captured_at, i.submitted_at) at time zone 'Asia/Baghdad' as local_at
    from public.installations i
    where (p_team is null or i.team = p_team))
  select b.id, b.task_id, btrim(b.new_serial), b.team, nullif(btrim(b.technician), ''),
    coalesce(nullif(btrim(b.feeder), ''), '—'), b.status,
    b.local_at::date, (extract(hour from b.local_at) * 60 + extract(minute from b.local_at))::integer, b.submitted_at,
    case when b.status = 'approved' then coalesce(h.state, 'not_sent') end, h.at,
    case when b.status = 'approved' then c.communicating end, c.made_at,
    exists (select 1 from public.meter_issues x where x.installation_id = b.id and x.closed_at is null),
    exists (select 1 from public.installation_events e where e.installation_id = b.id and e.action = 'returned')
  from base b
  left join private.meter_hexing_live() h on h.installation_id = b.id
  left join private.meter_comm_live() c on c.installation_id = b.id
  where (p_from is null or b.local_at::date >= p_from)
    and (p_to is null or b.local_at::date <= p_to)
$$;
revoke execute on function private.dash_rows(date, date, text) from public, anon, authenticated;

-- 3. Overview: the cards, the meter journey, daily installations, by feeder, and the "needs attention" lists.
--    Statuses (registered, communicating, …) are the state now of the period's meters.
create or replace function private.dash_overview(p_from date, p_to date, p_team text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_days integer; v_out json; v_team text := nullif(btrim(coalesce(p_team, '')), '');
begin
  perform private.dash_guard(p_from, p_to);
  select coalesce((select s.outdated_days from public.control_settings s where s.id), 3) into v_days;
  with r as materialized (select * from private.dash_rows(p_from, p_to, v_team)),
  span as (select coalesce(p_from, min(r.day)) as f, coalesce(p_to, max(r.day)) as t from r),
  days as (select d::date as day from span, generate_series(span.f, span.t, interval '1 day') d where span.f is not null and span.t is not null),
  tk as (select k.installation_id, k.priority from public.tickets k join r on r.id = k.installation_id where k.status <> 'closed')
  select json_build_object(
    'from', (select f from span), 'to', (select t from span),
    'cards', json_build_object(
      'installed', (select count(*) from r),
      'accepted', (select count(*) from r where r.status = 'approved'),
      'waiting', (select count(*) from r where r.status = 'pending'),
      'waiting_oldest', (select min(r.submitted_at) from r where r.status = 'pending'),
      'returned_now', (select count(*) from r where r.status = 'returned'),
      'sent_hexing', (select count(*) from r where r.hexing in ('in_file', 'registered', 'refused')),
      'registered', (select count(*) from r where r.hexing = 'registered'),
      'refused', (select count(*) from r where r.hexing = 'refused'),
      'communicating', (select count(*) from r where r.comm),
      'not_communicating', (select count(*) from r where r.comm = false),
      'outdated', (select count(*) from r where r.hexing = 'registered' and coalesce(r.comm_at, r.hexing_at) < now() - make_interval(days => v_days)),
      'issues_open', (select count(*) from r where r.issue_open),
      'tickets_open', (select count(*) from tk),
      'tickets_urgent', (select count(*) from tk where tk.priority = 'urgent'),
      'previous', case when p_from is not null and p_to is not null then (
        select count(*) from public.installations i
        where (v_team is null or i.team = v_team)
          and (coalesce(i.captured_at, i.submitted_at) at time zone 'Asia/Baghdad')::date between p_from - (p_to - p_from + 1) and p_from - 1) end,
      'installed_all', (select count(*) from public.installations),
      'customers', (select count(*) from public.customers),
      'outdated_days', v_days),
    'daily', (select coalesce(json_agg(json_build_object('day', d.day,
        'installed', (select count(*) from r where r.day = d.day),
        'accepted', (select count(*) from r where r.day = d.day and r.status = 'approved')) order by d.day), '[]'::json) from days d),
    'feeders', (select coalesce(json_agg(x order by x.installed desc, x.feeder), '[]'::json) from (
        select r.feeder, count(*) as installed, count(*) filter (where r.status = 'approved') as accepted,
          count(*) filter (where r.hexing = 'registered') as registered, count(*) filter (where r.comm) as communicating
        from r group by r.feeder) x),
    'attention', (select coalesce(json_agg(a order by a.kind, a.task_id), '[]'::json) from (
        select 'waiting_old' as kind, r.task_id, r.new_serial, r.team from r where r.status = 'pending' and r.submitted_at < now() - interval '2 days'
        union all select 'refused', r.task_id, r.new_serial, r.team from r where r.hexing = 'refused'
        union all select 'not_comm', r.task_id, r.new_serial, r.team from r where r.comm = false
        union all select 'outdated', r.task_id, r.new_serial, r.team from r
          where r.hexing = 'registered' and coalesce(r.comm_at, r.hexing_at) < now() - make_interval(days => v_days)
        union all select case when tk.priority = 'urgent' then 'ticket_urgent' else 'ticket' end, r.task_id, r.new_serial, r.team
          from tk join r on r.id = tk.installation_id
        union all select 'damaged', null, s.serial, s.team from public.stock_meters s
          where s.status = 'damaged' and (v_team is null or s.team = v_team)) a)
  ) into v_out;
  return v_out;
end $$;
revoke execute on function private.dash_overview(date, date, text) from public, anon;
grant execute on function private.dash_overview(date, date, text) to authenticated;

-- 4. Field operations: each team (installed, days worked, accepted, returned at least once, waiting, technicians, average
--    first and last installation of the day, average minutes between two houses, target of its tasks), each team each
--    day, the return reasons, and each technician. Minutes are minutes of the day in Iraq.
create or replace function private.dash_field(p_from date, p_to date, p_team text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_out json; v_team text := nullif(btrim(coalesce(p_team, '')), '');
begin
  perform private.dash_guard(p_from, p_to);
  with r as materialized (select * from private.dash_rows(p_from, p_to, v_team)),
  span as (select coalesce(p_from, min(r.day)) as f, coalesce(p_to, max(r.day)) as t from r),
  td as (select r.team, r.day, count(*) as n, min(r.mins) as first_m, max(r.mins) as last_m from r group by r.team, r.day),
  ev as (select e.reasons from public.installation_events e join r on r.id = e.installation_id where e.action = 'returned'),
  tg as (select o.value as team, sum(k.target)::integer as target
         from public.tasks k join public.lookup_options o on o.id = k.team_id
         where k.status <> 'cancelled' and (p_from is null or k.task_date >= p_from) and (p_to is null or k.task_date <= p_to)
           and (v_team is null or o.value = v_team)
         group by o.value)
  select json_build_object(
    'from', (select f from span), 'to', (select t from span),
    'all', json_build_object(
      'installed', (select count(*) from r),
      'days', (select count(distinct r.day) from r),
      'accepted', (select count(*) from r where r.status = 'approved'),
      'returned', (select count(*) from r where r.ever_returned),
      'waiting', (select count(*) from r where r.status = 'pending'),
      'teams', (select count(distinct r.team) from r),
      'techs', (select count(distinct lower(r.technician)) from r),
      'first_avg', (select round(avg(td.first_m)) from td),
      'last_avg', (select round(avg(td.last_m)) from td),
      'gap', (select case when sum(td.n - 1) > 0 then round(sum(td.last_m - td.first_m)::numeric / sum(td.n - 1)) end from td),
      'target', (select sum(tg.target) from tg)),
    'teams', (select coalesce(json_agg(x order by x.team), '[]'::json) from (
        select r.team, count(*) as installed, count(distinct r.day) as days,
          count(*) filter (where r.status = 'approved') as accepted, count(*) filter (where r.ever_returned) as returned,
          count(*) filter (where r.status = 'pending') as waiting, count(distinct lower(r.technician)) as techs,
          (select round(avg(td.first_m)) from td where td.team = r.team) as first_avg,
          (select round(avg(td.last_m)) from td where td.team = r.team) as last_avg,
          (select case when sum(td.n - 1) > 0 then round(sum(td.last_m - td.first_m)::numeric / sum(td.n - 1)) end from td where td.team = r.team) as gap,
          (select tg.target from tg where tg.team = r.team) as target
        from r group by r.team) x),
    'team_days', (select coalesce(json_agg(json_build_object('team', td.team, 'day', td.day, 'n', td.n) order by td.day, td.team), '[]'::json) from td),
    'reasons', (select coalesce(json_agg(x order by x.n desc, x.reason), '[]'::json) from (
        select coalesce(u.reason, 'none') as reason, count(*) as n
        from ev left join lateral unnest(case when cardinality(ev.reasons) > 0 then ev.reasons end) u(reason) on true
        group by 1) x),
    'techs', (select coalesce(json_agg(x order by x.installed desc, x.technician), '[]'::json) from (
        select min(r.technician) as technician, r.team, count(*) as installed, count(*) filter (where r.ever_returned) as returned
        from r where r.technician is not null group by lower(r.technician), r.team) x)
  ) into v_out;
  return v_out;
end $$;
revoke execute on function private.dash_field(date, date, text) from public, anon;
grant execute on function private.dash_field(date, date, text) to authenticated;

-- 5. Public wrappers (run with the caller's rights; each function checks the role).
create or replace function public.dash_overview(p_from date, p_to date, p_team text)
returns json language sql stable security invoker set search_path = '' as $$ select private.dash_overview(p_from, p_to, p_team) $$;
revoke execute on function public.dash_overview(date, date, text) from public, anon;
grant execute on function public.dash_overview(date, date, text) to authenticated;

create or replace function public.dash_field(p_from date, p_to date, p_team text)
returns json language sql stable security invoker set search_path = '' as $$ select private.dash_field(p_from, p_to, p_team) $$;
revoke execute on function public.dash_field(date, date, text) from public, anon;
grant execute on function public.dash_field(date, date, text) to authenticated;
