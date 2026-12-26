-- Engineer's edit (2026-12-21, design approved by Dara 2026-12-26): "1 / 20 installed" on every task.
-- The planner and the control room may not read meter records, so this gives only the number of meters sent for each task
-- and when the last one was sent. The same meters the supervisor sees counted on the task (installations.work_task).
-- Only people who may read all tasks. Additive; the mini form does not use it.
create function private.task_progress(p_tasks uuid[])
returns table (task_id uuid, installed integer, last_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('planner', 'admin', 'manager', 'office', 'control') then raise exception 'Not allowed.'; end if;
  return query
    select i.work_task, count(*)::integer, max(i.submitted_at) from public.installations i
    where i.work_task = any (p_tasks) group by i.work_task;
end;
$$;
revoke execute on function private.task_progress(uuid[]) from public, anon;
grant execute on function private.task_progress(uuid[]) to authenticated;
create function public.task_progress(p_tasks uuid[])
returns table (task_id uuid, installed integer, last_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.task_progress(p_tasks) $$;
revoke execute on function public.task_progress(uuid[]) from public, anon;
grant execute on function public.task_progress(uuid[]) to authenticated;
