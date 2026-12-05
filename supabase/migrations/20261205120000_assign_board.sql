-- Phase 10 (approved by Dara 2026-12-05): assign a task to a team and a supervisor; statuses for the daily board.
-- Also fixes the phase 9 fault: removing a task's transformers while the task itself is being deleted.

-- 1) Who does the task
alter table public.tasks
  add column supervisor_id uuid references public.profiles(id) on delete set null,
  add column team_id bigint references public.lookup_options(id) on delete set null,
  add column assigned_at timestamptz,
  add column assigned_by uuid references auth.users(id) on delete set null;
create index tasks_supervisor_idx on public.tasks (supervisor_id);
create index tasks_team_idx on public.tasks (team_id);
create index tasks_assigned_by_idx on public.tasks (assigned_by);

alter table public.tasks drop constraint tasks_status_check;
alter table public.tasks add constraint tasks_status_check check (status in ('waiting', 'assigned', 'in_progress', 'done', 'cancelled'));
alter table public.task_events drop constraint task_events_action_check;
alter table public.task_events add constraint task_events_action_check
  check (action in ('create', 'edit', 'add_transformer', 'remove_transformer', 'cancel', 'assign', 'unassign'));

grant update (supervisor_id) on public.tasks to authenticated;

-- 2) A supervisor sees the tasks given to them (and their transformers)
create policy "tasks read own" on public.tasks for select to authenticated
  using (supervisor_id = (select auth.uid()));
create policy "task transformers read own" on public.task_transformers for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and t.supervisor_id = (select auth.uid())));

-- 3) Planner, manager and control room can see who is who (names and teams for the board and the history)
create policy "staff read profiles" on public.profiles for select to authenticated
  using ((select private.has_role('planner', 'manager', 'control')));

-- 4) Checks: the supervisor must be an active field supervisor; the team follows the supervisor;
--    the status follows the assignment; work already started or finished cannot be reassigned.
create or replace function private.task_before_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare sup public.profiles;
begin
  new.area := btrim(new.area);
  new.notes := nullif(btrim(coalesce(new.notes, '')), '');
  if not exists (select 1 from public.lookup_options f where f.id = new.feeder_id and f.kind = 'feeder') then
    raise exception 'Choose a feeder.';
  end if;
  if tg_op = 'INSERT' then
    new.code := 'T-' || lpad(nextval('private.task_code_seq')::text, 4, '0');
    new.created_by := (select auth.uid());
    new.status := 'waiting'; new.cancel_reason := null;
    new.supervisor_id := null; new.team_id := null; new.assigned_at := null; new.assigned_by := null;
    return new;
  end if;
  if old.status = 'cancelled' then raise exception 'A cancelled task cannot be changed.'; end if;
  if new.status = 'cancelled' then
    if old.status in ('in_progress', 'done') then raise exception 'Work has started; this task cannot be cancelled.'; end if;
    if length(btrim(coalesce(new.cancel_reason, ''))) = 0 then raise exception 'Give the reason for cancelling.'; end if;
    return new;
  end if;
  new.cancel_reason := null;
  new.updated_at := now();
  if new.supervisor_id is distinct from old.supervisor_id then
    if old.status in ('in_progress', 'done') then raise exception 'Work has started; the supervisor cannot change.'; end if;
    if new.supervisor_id is null then
      new.team_id := null; new.status := 'waiting'; new.assigned_at := null; new.assigned_by := null;
    else
      select * into sup from public.profiles p where p.id = new.supervisor_id;
      if sup.id is null or sup.role <> 'supervisor' or not sup.active then raise exception 'Choose an active field supervisor.'; end if;
      new.team_id := (select o.id from public.lookup_options o where o.kind = 'team' and o.value = sup.team limit 1);
      new.status := 'assigned'; new.assigned_at := now(); new.assigned_by := (select auth.uid());
    end if;
  elsif new.status is distinct from old.status then
    -- In progress and done come from the field app (later phases), not from the planner.
    raise exception 'The status follows the work in the field.';
  end if;
  return new;
end;
$$;

create or replace function private.task_log()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then insert into public.task_events (task_id, action, changed_by) values (new.id, 'create', me); return null; end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    insert into public.task_events (task_id, action, new_value, changed_by) values (new.id, 'cancel', new.cancel_reason, me); return null;
  end if;
  if new.supervisor_id is distinct from old.supervisor_id then
    insert into public.task_events (task_id, action, old_value, new_value, changed_by) values (new.id,
      case when new.supervisor_id is null then 'unassign' else 'assign' end,
      (select p.full_name from public.profiles p where p.id = old.supervisor_id),
      (select p.full_name from public.profiles p where p.id = new.supervisor_id), me);
  end if;
  if new.task_date <> old.task_date then insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'date', old.task_date::text, new.task_date::text, me); end if;
  if new.area <> old.area then insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'area', old.area, new.area, me); end if;
  if new.feeder_id <> old.feeder_id then
    insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'feeder',
      (select f.value from public.lookup_options f where f.id = old.feeder_id), (select f.value from public.lookup_options f where f.id = new.feeder_id), me);
  end if;
  if new.target <> old.target then insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'target', old.target::text, new.target::text, me); end if;
  if new.priority <> old.priority then insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'priority', old.priority, new.priority, me); end if;
  if new.notes is distinct from old.notes then insert into public.task_events (task_id, action, field, changed_by) values (new.id, 'edit', 'notes', me); end if;
  return null;
end;
$$;

-- 5) Phase 9 fix: when the task itself is being deleted, its transformers go without checks or history.
create or replace function private.task_transformer_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare t public.tasks; tr_name text;
begin
  select * into t from public.tasks where id = coalesce(new.task_id, old.task_id);
  if t.id is null then return coalesce(new, old); end if;
  if t.status = 'cancelled' then raise exception 'A cancelled task cannot be changed.'; end if;
  if tg_op = 'INSERT' then
    select o.value into tr_name from public.lookup_options o where o.id = new.transformer_id and o.kind = 'transformer';
    if tr_name is null then raise exception 'Choose transformers only.'; end if;
    if t.created_at <> now() then
      insert into public.task_events (task_id, action, new_value, changed_by) values (t.id, 'add_transformer', tr_name, (select auth.uid()));
    end if;
    return new;
  end if;
  select o.value into tr_name from public.lookup_options o where o.id = old.transformer_id;
  insert into public.task_events (task_id, action, old_value, changed_by) values (t.id, 'remove_transformer', tr_name, (select auth.uid()));
  return old;
end;
$$;
