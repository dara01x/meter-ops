-- Encroachment meters go through the normal flow (Dara, 2026-12-12): the reviewer (Omed) reviews them like any other
-- record (without the payment parts, which only the payments role, the admin and the supervisor read), and once
-- accepted they go into HEXING files like other meters. The only change: hexing_ready_rows no longer leaves them out.
-- Same signature and body as 20261212090000_hexing_result.sql otherwise. The mini form's tables are not touched.

create or replace function private.hexing_ready_rows()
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
  where i.status = 'approved'
    and (l.installation_id is null or not private.hexing_same(l.row, private.hexing_row(i)) or r.result = 'refused')
  order by i.reviewed_at nulls first, i.submitted_at, i.id
$$;
revoke execute on function private.hexing_ready_rows() from public, anon, authenticated;
