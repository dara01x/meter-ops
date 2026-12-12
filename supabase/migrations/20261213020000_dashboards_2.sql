-- Phase 29: dashboards 2 (design docs/artifacts/phase-29-dashboards-2.html, approved 2026-12-12).
-- Read only, no new tables: three functions count the figures of a period (Iraq days, both ends included; null = open)
-- and a team (null = all), like phase 28. Nothing is changed; installations and the mini form are only read.
--   dash_map      the meters on the map, coverage squares, nearest transformer, position quality (admin, manager, planner)
--   dash_monitor  from accepted to communicating: step times, what waits now, communication by day (+ control room)
--   dash_tech     tickets and engineers (+ control room)
-- The customer → transformer link in the network file is wrong (engineer's question 9), so a meter and a customer are
-- counted with the transformer nearest to their position.

-- 1. Monitoring and technical work are also open to the control room.
create or replace function private.dash_guard_ops(p_from date, p_to date)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('admin', 'manager', 'planner', 'control') then raise exception 'Not allowed.'; end if;
  if p_from is not null and p_to is not null and p_from > p_to then raise exception 'The start date is after the end date.'; end if;
end $$;
revoke execute on function private.dash_guard_ops(date, date) from public, anon, authenticated;

-- 2. Map and distribution.
--    points: [id, INS, meter number, team, lat, lon, GPS accuracy m, review status, HEXING, communicating, open issue,
--             nearest transformer id, its distance m]
--    cells:  [row, column, customers, meters] of squares of `cell.lat` × `cell.lon` degrees (≈ 250 m)
--    transformers: [id, name, feeder, lat, lon, customers nearest to it (only where it has meters), meters]
create or replace function private.dash_map(p_from date, p_to date, p_team text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_out json; v_team text := nullif(btrim(coalesce(p_team, '')), '');
  c_lat constant double precision := 0.00225; c_lon constant double precision := 0.0027;  -- coverage squares
  n_lat constant double precision := 0.002;   n_lon constant double precision := 0.0024;  -- nearest-transformer search
  k_lon constant double precision := 0.8315;                                               -- cos(33.75°)
begin
  perform private.dash_guard(p_from, p_to);
  with r as materialized (
    select d.*, i.latitude as lat, i.longitude as lon, i.gps_accuracy_m as acc
    from private.dash_rows(p_from, p_to, v_team) d join public.installations i on i.id = d.id),
  tr as materialized (
    select o.id, o.value as name, f.value as feeder, t.latitude as lat, t.longitude as lon,
      floor(t.latitude / n_lat)::integer as gy, floor(t.longitude / n_lon)::integer as gx
    from public.lookup_options o join public.transformer_details t on t.transformer_id = o.id
    left join public.lookup_options f on f.id = o.feeder_id
    where o.kind = 'transformer' and t.latitude is not null and t.longitude is not null),
  -- nearest transformer of each meter: first among the 3 × 3 search squares around it, else among all (rare)
  mnear as materialized (
    select distinct on (r.id) r.id, tr.id as tid, (tr.lat - r.lat) ^ 2 + ((tr.lon - r.lon) * k_lon) ^ 2 as d2
    from r cross join (values (-1), (0), (1)) a(dy) cross join (values (-1), (0), (1)) b(dx)
    join tr on tr.gy = floor(r.lat / n_lat)::integer + a.dy and tr.gx = floor(r.lon / n_lon)::integer + b.dx
    where r.lat is not null and r.lon is not null
    order by r.id, 3),
  mfar as (
    select r.id, n.tid, n.d2 from r cross join lateral (
      select tr.id as tid, (tr.lat - r.lat) ^ 2 + ((tr.lon - r.lon) * k_lon) ^ 2 as d2 from tr order by 2 limit 1) n
    where r.lat is not null and r.lon is not null and not exists (select 1 from mnear m where m.id = r.id)),
  mt as (select x.id, x.tid, round(sqrt(x.d2) * 111320)::integer as dist from (select * from mnear union all select * from mfar) x),
  -- customers nearest to the transformers that have meters (only those customers can be nearest to them)
  used as materialized (select distinct tr.id, tr.gy, tr.gx from mt join tr on tr.id = mt.tid),
  ucell as (select distinct used.gy + a.dy as gy, used.gx + b.dx as gx
    from used cross join (values (-1), (0), (1)) a(dy) cross join (values (-1), (0), (1)) b(dx)),
  cu as materialized (
    select c.id, c.latitude as lat, c.longitude as lon from public.customers c
    join ucell on ucell.gy = floor(c.latitude / n_lat)::integer and ucell.gx = floor(c.longitude / n_lon)::integer),
  cnear as (
    select distinct on (cu.id) cu.id, tr.id as tid
    from cu cross join (values (-1), (0), (1)) a(dy) cross join (values (-1), (0), (1)) b(dx)
    join tr on tr.gy = floor(cu.lat / n_lat)::integer + a.dy and tr.gx = floor(cu.lon / n_lon)::integer + b.dx
    order by cu.id, (tr.lat - cu.lat) ^ 2 + ((tr.lon - cu.lon) * k_lon) ^ 2),
  tcount as (select cnear.tid, count(*) as n from cnear join used on used.id = cnear.tid group by cnear.tid),
  mcount as (select mt.tid, count(*) as n from mt group by mt.tid),
  cells as (
    select coalesce(a.gy, b.gy) as gy, coalesce(a.gx, b.gx) as gx, coalesce(a.n, 0) as customers, coalesce(b.n, 0) as meters
    from (select floor(c.latitude / c_lat)::integer as gy, floor(c.longitude / c_lon)::integer as gx, count(*) as n
          from public.customers c where c.latitude is not null and c.longitude is not null group by 1, 2) a
    full join (select floor(r.lat / c_lat)::integer as gy, floor(r.lon / c_lon)::integer as gx, count(*) as n
          from r where r.lat is not null and r.lon is not null group by 1, 2) b on b.gy = a.gy and b.gx = a.gx)
  select json_build_object(
    'cell', json_build_object('lat', c_lat, 'lon', c_lon),
    'cards', json_build_object(
      'meters', (select count(*) from r),
      'no_gps', (select count(*) from r where r.lat is null or r.lon is null),
      'transformers_used', (select count(*) from used),
      'transformers', (select count(*) from tr),
      'customers', (select count(*) from public.customers),
      'started_customers', (select coalesce(sum(cells.customers), 0) from cells where cells.meters > 0),
      'started_meters', (select coalesce(sum(cells.meters), 0) from cells where cells.meters > 0 and cells.customers > 0),
      'weak_gps', (select count(*) from r where r.acc > 50),
      'outside', (select count(*) from mt where mt.dist > 1000)),
    'points', (select coalesce(json_agg(json_build_array(r.id, r.task_id, r.new_serial, r.team, round(r.lat::numeric, 6),
        round(r.lon::numeric, 6), round(r.acc), r.status, r.hexing, r.comm, r.issue_open, mt.tid, mt.dist) order by r.day, r.task_id), '[]'::json)
        from r left join mt on mt.id = r.id),
    'cells', (select coalesce(json_agg(json_build_array(cells.gy, cells.gx, cells.customers, cells.meters)), '[]'::json) from cells),
    'transformers', (select coalesce(json_agg(json_build_array(tr.id, tr.name, tr.feeder, round(tr.lat::numeric, 6), round(tr.lon::numeric, 6),
        tcount.n, coalesce(mcount.n, 0)) order by coalesce(mcount.n, 0) desc, tr.name), '[]'::json)
        from tr left join tcount on tcount.tid = tr.id left join mcount on mcount.tid = tr.id)
  ) into v_out;
  return v_out;
end $$;
revoke execute on function private.dash_map(date, date, text) from public, anon;
grant execute on function private.dash_map(date, date, text) to authenticated;

-- 3. Meter monitoring: the state now of the period's meters, how long each step took (hours: average and the slowest 10%),
--    what waits at each step now (age in whole days), communication at the end of each day, by feeder, HEXING's reasons.
create or replace function private.dash_monitor(p_from date, p_to date, p_team text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_days integer; v_out json; v_team text := nullif(btrim(coalesce(p_team, '')), '');
  v_today date := (now() at time zone 'Asia/Baghdad')::date;
begin
  perform private.dash_guard_ops(p_from, p_to);
  select coalesce((select s.outdated_days from public.control_settings s where s.id), 3) into v_days;
  with r as materialized (
    select d.*, i.submitted_at as sent_at, coalesce(i.resent_at, i.submitted_at) as waiting_from, i.reviewed_at,
      (select min(e.at) from public.installation_events e where e.installation_id = d.id and e.action in ('accepted', 'returned')) as reviewed_first,
      (select min(e.at) from public.installation_events e where e.installation_id = d.id and e.action = 'accepted') as accepted_first,
      (select min(f.made_at) from public.hexing_file_meters m join public.hexing_files f on f.id = m.file_id
        where m.installation_id = d.id and f.status <> 'cancelled') as file_first,
      h.message as hexing_message
    from private.dash_rows(p_from, p_to, v_team) d join public.installations i on i.id = d.id
    left join private.meter_hexing_live() h on h.installation_id = d.id),
  cc as materialized (
    select c.installation_id, c.communicating, c.made_at
    from public.meter_comm_checks c join r on r.id = c.installation_id
    left join public.meter_comm_reports p on p.id = c.report_id
    where p.undone_at is null),
  t as (
    select r.*, case when r.hexing = 'registered' then r.hexing_at end as reg_at,
      (select min(cc.made_at) from cc where cc.installation_id = r.id and cc.communicating) as comm_first
    from r),
  st as (
    select 'review' as step, 1 as o, extract(epoch from t.reviewed_first - t.sent_at) / 3600 as h from t where t.reviewed_first >= t.sent_at
    union all select 'to_file', 2, extract(epoch from t.file_first - t.accepted_first) / 3600 from t where t.file_first >= t.accepted_first
    union all select 'to_reg', 3, extract(epoch from t.reg_at - t.file_first) / 3600 from t where t.reg_at >= t.file_first
    union all select 'to_comm', 4, extract(epoch from t.comm_first - t.reg_at) / 3600 from t where t.comm_first >= t.reg_at),
  w as (
    select 'review' as step, 1 as o, t.task_id, t.new_serial, t.team, t.waiting_from as since from t where t.status = 'pending'
    union all select 'to_send', 2, t.task_id, t.new_serial, t.team,
      case when t.hexing = 'refused' then t.hexing_at else coalesce(t.reviewed_at, t.accepted_first) end
      from t where t.hexing in ('not_sent', 'refused')
    union all select 'to_reg', 3, t.task_id, t.new_serial, t.team, t.hexing_at from t where t.hexing = 'in_file'
    union all select 'to_comm', 4, t.task_id, t.new_serial, t.team, t.hexing_at from t where t.hexing = 'registered' and t.comm is not true),
  wa as (select w.*, floor(extract(epoch from now() - w.since) / 86400)::integer as age from w),
  span as (select coalesce(p_from, min(r.day)) as f, coalesce(p_to, greatest(max(r.day), v_today)) as t from r),
  days as (select d::date as day from span, generate_series(span.f, span.t, interval '1 day') d where span.f is not null)
  select json_build_object(
    'from', (select f from span), 'to', (select span.t from span),
    'cards', json_build_object(
      'accepted', (select count(*) from t where t.status = 'approved'),
      'registered', (select count(*) from t where t.hexing = 'registered'),
      'communicating', (select count(*) from t where t.comm),
      'not_communicating', (select count(*) from t where t.comm = false),
      'outdated', (select count(*) from t where t.hexing = 'registered' and coalesce(t.comm_at, t.hexing_at) < now() - make_interval(days => v_days)),
      'outdated_days', v_days,
      'acc_to_reg_h', (select round((avg(extract(epoch from t.reg_at - t.accepted_first)) / 3600)::numeric, 1) from t where t.reg_at >= t.accepted_first)),
    'steps', (select coalesce(json_agg(x order by x.o), '[]'::json) from (
        select st.step, st.o, count(*) as n, round(avg(st.h)::numeric, 1) as avg_h,
          round((percentile_cont(0.9) within group (order by st.h))::numeric, 1) as p90_h
        from st group by st.step, st.o) x),
    'waiting', (select coalesce(json_agg(x order by x.o), '[]'::json) from (
        select wa.step, wa.o, count(*) filter (where wa.age < 1) as b0, count(*) filter (where wa.age between 1 and 3) as b1,
          count(*) filter (where wa.age between 4 and 7) as b2, count(*) filter (where wa.age > 7) as b3, count(*) as n
        from wa group by wa.step, wa.o) x),
    'waiting_list', (select coalesce(json_agg(json_build_object('step', wa.step, 'task_id', wa.task_id, 'new_serial', wa.new_serial,
        'team', wa.team, 'since', wa.since) order by wa.o, wa.since), '[]'::json) from wa),
    'comm_daily', (select coalesce(json_agg(json_build_object('day', d.day, 'comm', x.comm, 'not_comm', x.not_comm) order by d.day), '[]'::json)
        from days d cross join lateral (
          select count(*) filter (where y.communicating) as comm, count(*) filter (where not y.communicating) as not_comm
          from (select distinct on (cc.installation_id) cc.communicating from cc
                where cc.made_at < ((d.day + 1)::timestamp at time zone 'Asia/Baghdad')
                order by cc.installation_id, cc.made_at desc) y) x),
    'feeders', (select coalesce(json_agg(x order by x.not_comm desc, x.registered desc, x.feeder), '[]'::json) from (
        select t.feeder, count(*) as registered, count(*) filter (where t.comm = false) as not_comm,
          count(*) filter (where coalesce(t.comm_at, t.hexing_at) < now() - make_interval(days => v_days)) as outdated
        from t where t.hexing = 'registered' group by t.feeder) x),
    'refusals', (select coalesce(json_agg(x order by x.n desc, x.reason), '[]'::json) from (
        select coalesce(nullif(btrim(t.hexing_message), ''), '—') as reason, count(*) as n
        from t where t.hexing = 'refused' group by 1) x)
  ) into v_out;
  return v_out;
end $$;
revoke execute on function private.dash_monitor(date, date, text) from public, anon;
grant execute on function private.dash_monitor(date, date, text) to authenticated;

-- 4. Technical work: tickets opened, closed and open now, the time of each stage (hours), each engineer, the reasons of
--    technical issues opened in the period, the open tickets, and each ticket of the period (for Excel).
create or replace function private.dash_tech(p_from date, p_to date, p_team text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_out json; v_team text := nullif(btrim(coalesce(p_team, '')), '');
  v_today date := (now() at time zone 'Asia/Baghdad')::date;
begin
  perform private.dash_guard_ops(p_from, p_to);
  with k as materialized (
    select t.*, i.task_id, btrim(i.new_serial) as new_serial, i.team, p.full_name as engineer,
      (t.opened_at at time zone 'Asia/Baghdad')::date as open_day,
      case when t.status = 'closed' then (t.closed_at at time zone 'Asia/Baghdad')::date end as close_day,
      (select min(e.at) from public.ticket_events e where e.ticket_id = t.id and e.kind = 'started') as started_first,
      (select min(e.at) from public.ticket_events e where e.ticket_id = t.id and e.kind = 'sent_check') as sent_first
    from public.tickets t join public.installations i on i.id = t.installation_id
    left join public.profiles p on p.id = t.engineer_id
    where (v_team is null or i.team = v_team)),
  inp as (select k.* from k where (p_from is null or k.open_day >= p_from) and (p_to is null or k.open_day <= p_to)),
  cl as (select k.* from k where k.close_day is not null and (p_from is null or k.close_day >= p_from) and (p_to is null or k.close_day <= p_to)),
  ev as (
    select e.kind, e.ticket_id, k.engineer_id from public.ticket_events e join k on k.id = e.ticket_id
    where e.kind in ('checked_bad', 'reopened')
      and (p_from is null or (e.at at time zone 'Asia/Baghdad')::date >= p_from)
      and (p_to is null or (e.at at time zone 'Asia/Baghdad')::date <= p_to)),
  sg as (
    select 'start' as stage, 1 as o, extract(epoch from inp.started_first - inp.opened_at) / 3600 as h from inp where inp.started_first >= inp.opened_at
    union all select 'work', 2, extract(epoch from inp.sent_first - inp.started_first) / 3600 from inp where inp.sent_first >= inp.started_first
    union all select 'check', 3, extract(epoch from inp.closed_at - inp.sent_first) / 3600 from inp
      where inp.status = 'closed' and inp.closed_at >= inp.sent_first),
  span as (select coalesce(p_from, (select min(k.open_day) from k)) as f, coalesce(p_to, v_today) as t),
  days as (select d::date as day from span, generate_series(span.f, span.t, interval '1 day') d where span.f is not null),
  iss as (
    select x.reason from public.meter_issues x join public.installations i on i.id = x.installation_id
    where (v_team is null or i.team = v_team)
      and (p_from is null or (x.opened_at at time zone 'Asia/Baghdad')::date >= p_from)
      and (p_to is null or (x.opened_at at time zone 'Asia/Baghdad')::date <= p_to))
  select json_build_object(
    'from', (select f from span), 'to', (select span.t from span),
    'cards', json_build_object(
      'opened', (select count(*) from inp),
      'closed', (select count(*) from cl),
      'open_now', (select count(*) from k where k.status <> 'closed'),
      'urgent_now', (select count(*) from k where k.status <> 'closed' and k.priority = 'urgent'),
      'fix_avg_h', (select round((avg(extract(epoch from cl.closed_at - cl.opened_at)) / 3600)::numeric, 1) from cl),
      'sent_back', (select count(*) from ev where ev.kind = 'checked_bad'),
      'reopened', (select count(*) from ev where ev.kind = 'reopened')),
    'daily', (select coalesce(json_agg(json_build_object('day', d.day,
        'opened', (select count(*) from k where k.open_day = d.day),
        'closed', (select count(*) from k where k.close_day = d.day)) order by d.day), '[]'::json) from days d),
    'stages', (select coalesce(json_agg(x order by x.o), '[]'::json) from (
        select sg.stage, sg.o, count(*) as n, round(avg(sg.h)::numeric, 1) as avg_h,
          round((percentile_cont(0.9) within group (order by sg.h))::numeric, 1) as p90_h
        from sg group by sg.stage, sg.o) x),
    'engineers', (select coalesce(json_agg(x order by x.assigned desc, x.open desc, x.engineer), '[]'::json) from (
        select e.engineer_id, max(k.engineer) as engineer,
          (select count(*) from inp where inp.engineer_id = e.engineer_id) as assigned,
          (select count(*) from cl where cl.engineer_id = e.engineer_id) as closed,
          count(*) filter (where k.status <> 'closed') as open,
          (select round((avg(extract(epoch from cl.closed_at - cl.opened_at)) / 3600)::numeric, 1) from cl where cl.engineer_id = e.engineer_id) as fix_avg_h,
          (select count(*) from ev where ev.kind = 'checked_bad' and ev.engineer_id = e.engineer_id) as sent_back
        from (select distinct k.engineer_id from k where k.engineer_id is not null) e
        join k on k.engineer_id = e.engineer_id group by e.engineer_id) x
      where x.assigned > 0 or x.closed > 0 or x.open > 0),
    'reasons', (select coalesce(json_agg(x order by x.n desc, x.reason), '[]'::json) from (
        select iss.reason, count(*) as n from iss group by iss.reason) x),
    'open', (select coalesce(json_agg(json_build_object('code', k.code, 'task_id', k.task_id, 'new_serial', k.new_serial, 'team', k.team,
        'engineer', k.engineer, 'status', k.status, 'priority', k.priority, 'opened_at', k.opened_at)
        order by (k.priority = 'urgent') desc, k.opened_at), '[]'::json) from k where k.status <> 'closed'),
    'tickets', (select coalesce(json_agg(json_build_object('code', inp.code, 'task_id', inp.task_id, 'new_serial', inp.new_serial,
        'team', inp.team, 'engineer', inp.engineer, 'status', inp.status, 'priority', inp.priority, 'opened_at', inp.opened_at,
        'started_at', inp.started_first, 'sent_at', inp.sent_first, 'closed_at', case when inp.status = 'closed' then inp.closed_at end)
        order by inp.opened_at), '[]'::json) from inp)
  ) into v_out;
  return v_out;
end $$;
revoke execute on function private.dash_tech(date, date, text) from public, anon;
grant execute on function private.dash_tech(date, date, text) to authenticated;

-- 5. Public wrappers (run with the caller's rights; each function checks the role).
create or replace function public.dash_map(p_from date, p_to date, p_team text)
returns json language sql stable security invoker set search_path = '' as $$ select private.dash_map(p_from, p_to, p_team) $$;
revoke execute on function public.dash_map(date, date, text) from public, anon;
grant execute on function public.dash_map(date, date, text) to authenticated;

create or replace function public.dash_monitor(p_from date, p_to date, p_team text)
returns json language sql stable security invoker set search_path = '' as $$ select private.dash_monitor(p_from, p_to, p_team) $$;
revoke execute on function public.dash_monitor(date, date, text) from public, anon;
grant execute on function public.dash_monitor(date, date, text) to authenticated;

create or replace function public.dash_tech(p_from date, p_to date, p_team text)
returns json language sql stable security invoker set search_path = '' as $$ select private.dash_tech(p_from, p_to, p_team) $$;
revoke execute on function public.dash_tech(date, date, text) from public, anon;
grant execute on function public.dash_tech(date, date, text) to authenticated;
