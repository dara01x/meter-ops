-- Phase 8 (approved by Dara 2026-12-09): the map.
-- Additive: three read-only functions, no new tables. All are security invoker, so each table's own
-- rules decide what the caller sees (network: admin, planner, manager, office, control, engineer;
-- installations: the mini form's rules).

-- A short stamp that changes whenever the network data changes. The app keeps the points on the
-- device and asks for them again only when this stamp is different.
create or replace function public.network_map_version()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select concat_ws('|',
    (select count(*) || '-' || coalesce(max(loaded_at)::text, '') from public.customers),
    (select count(*) || '-' || coalesce(max(loaded_at)::text, '') from public.transformer_details),
    (select count(*) from public.lookup_options where kind in ('feeder', 'transformer')),
    (select coalesce(max(id), 0) from public.network_loads));
$$;

-- Every feeder, transformer and customer point, packed in columns so 32,000 points stay small:
-- positions are whole micro-degrees counted from a base corner, and ids and positions are stored as
-- the difference from the row before (the app adds them back up). No names or phones: those are
-- read one at a time when a point is tapped.
create or replace function public.network_map_points()
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  with base as (
    select floor(min(latitude))::int as lat0, floor(min(longitude))::int as lng0
    from public.transformer_details where latitude is not null
  ),
  fd as (
    select f.id, coalesce(d.number, '') as number, f.value as name
    from public.lookup_options f
    left join public.feeder_details d on d.feeder_id = f.id
    where f.kind = 'feeder'
  ),
  tr as (
    select t.id, t.feeder_id, coalesce(td.code, t.value) as code,
      round((td.latitude - b.lat0) * 1e6)::int as y, round((td.longitude - b.lng0) * 1e6)::int as x
    from public.lookup_options t
    join public.transformer_details td on td.transformer_id = t.id
    cross join base b
    where t.kind = 'transformer' and td.latitude is not null and td.longitude is not null
  ),
  cu as (
    select c.id, c.transformer_id as t, case when c.kind = 'regular' then 'r' else 'e' end as k,
      round((c.latitude - b.lat0) * 1e6)::int as y, round((c.longitude - b.lng0) * 1e6)::int as x
    from public.customers c
    cross join base b
    where c.latitude is not null and c.longitude is not null
  ),
  cud as (
    select k, t,
      id - coalesce(lag(id) over w, 0) as did,
      t - coalesce(lag(t) over w, 0) as dt,
      y - coalesce(lag(y) over w, 0) as dy,
      x - coalesce(lag(x) over w, 0) as dx,
      row_number() over w as n
    from cu
    window w as (order by t, y, id)
  )
  select json_build_object(
    'base', (select json_build_array(lat0, lng0) from base),
    'feeders', (select coalesce(json_agg(json_build_array(id, number, name) order by number, id), '[]') from fd),
    'transformers', (select json_build_object(
        'id', coalesce(array_agg(id order by id), '{}'),
        'f', coalesce(array_agg(feeder_id order by id), '{}'),
        'code', coalesce(array_agg(code order by id), '{}'),
        'y', coalesce(array_agg(y order by id), '{}'),
        'x', coalesce(array_agg(x order by id), '{}')) from tr),
    'customers', (select json_build_object(
        'id', coalesce(array_agg(did order by n), '{}'),
        't', coalesce(array_agg(dt order by n), '{}'),
        'y', coalesce(array_agg(dy order by n), '{}'),
        'x', coalesce(array_agg(dx order by n), '{}'),
        'k', coalesce(string_agg(k, '' order by n), '')) from cud)
  );
$$;

-- The installed meters (the mini form's records) with their own GPS point, joined to the customer
-- with the same account number when there is one. Small, so it is read fresh every time.
create or replace function public.map_installations()
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(json_agg(json_build_array(
      i.id, i.task_id, i.status, round(i.latitude::numeric, 6), round(i.longitude::numeric, 6),
      a.customer_id, i.submitted_at) order by i.submitted_at), '[]')
  from public.installations i
  left join (select account_no, min(id) as customer_id from public.customers where account_no is not null group by account_no) a
    on a.account_no = trim(i.customer_account)
  where i.latitude is not null and i.longitude is not null;
$$;

revoke all on function public.network_map_version(), public.network_map_points(), public.map_installations() from public, anon;
grant execute on function public.network_map_version(), public.network_map_points(), public.map_installations() to authenticated;
