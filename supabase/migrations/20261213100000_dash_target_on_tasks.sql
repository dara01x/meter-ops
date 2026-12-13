-- Dashboards: the "% of target" on the Field work tab compared ALL installed meters (most come from the mini form, on no
-- task) with the targets of the tasks, so one task of 2 meters showed 14150% (found in the phase 30 test, 2026-12-13).
-- dash_field now also returns "done": the meters installed on those same tasks (installations.work_task), per team and
-- in total, and the screen divides done by target. Read only; nothing else changes. The public wrapper stays as it is.
create or replace function private.dash_field(p_from date, p_to date, p_team text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_out json; v_team text := nullif(btrim(coalesce(p_team, '')), '');
begin
  perform private.dash_guard(p_from, p_to);
  with r as materialized (select * from private.dash_rows(p_from, p_to, v_team)),
  span as (select coalesce(p_from, min(r.day)) as f, coalesce(p_to, max(r.day)) as t from r),
  td as (select r.team, r.day, count(*) as n, min(r.mins) as first_m, max(r.mins) as last_m from r group by r.team, r.day),
  ev as (select e.reasons from public.installation_events e join r on r.id = e.installation_id where e.action = 'returned'),
  tg as (select o.value as team, sum(k.target)::integer as target,
           sum((select count(*) from public.installations i where i.work_task = k.id))::integer as done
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
      'target', (select sum(tg.target) from tg),
      'done', (select sum(tg.done) from tg)),
    'teams', (select coalesce(json_agg(x order by x.team), '[]'::json) from (
        select r.team, count(*) as installed, count(distinct r.day) as days,
          count(*) filter (where r.status = 'approved') as accepted, count(*) filter (where r.ever_returned) as returned,
          count(*) filter (where r.status = 'pending') as waiting, count(distinct lower(r.technician)) as techs,
          (select round(avg(td.first_m)) from td where td.team = r.team) as first_avg,
          (select round(avg(td.last_m)) from td where td.team = r.team) as last_avg,
          (select case when sum(td.n - 1) > 0 then round(sum(td.last_m - td.first_m)::numeric / sum(td.n - 1)) end from td where td.team = r.team) as gap,
          (select tg.target from tg where tg.team = r.team) as target,
          (select tg.done from tg where tg.team = r.team) as done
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
