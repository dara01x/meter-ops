-- Phase 13 (approved by Dara 2026-12-06): the field supervisor starts and stops work on a task,
-- with the time (from the server) and the phone's location recorded automatically.
-- Additive: one new table, new history actions, and the task's status may now follow the field work.

-- 1) Work sessions: one row from Start work to Stop work. The id is made on the phone (a resend is never saved twice).
create table public.work_sessions (
  id uuid primary key,
  task_id uuid not null references public.tasks(id) on delete cascade,
  supervisor_id uuid not null references public.profiles(id) on delete restrict,
  started_at timestamptz not null default now(),
  start_lat double precision check (start_lat between -90 and 90),
  start_lng double precision check (start_lng between -180 and 180),
  start_accuracy real check (start_accuracy between 0 and 100000),
  phone_started_at timestamptz,
  stopped_at timestamptz,
  stop_kind text check (stop_kind in ('break', 'finish')),
  stop_lat double precision check (stop_lat between -90 and 90),
  stop_lng double precision check (stop_lng between -180 and 180),
  stop_accuracy real check (stop_accuracy between 0 and 100000),
  phone_stopped_at timestamptz,
  check ((stopped_at is null) = (stop_kind is null))
);
create index work_sessions_task_idx on public.work_sessions (task_id, started_at);
create index work_sessions_supervisor_idx on public.work_sessions (supervisor_id);
-- One open session per supervisor at a time.
create unique index work_sessions_one_open on public.work_sessions (supervisor_id) where stopped_at is null;

alter table public.work_sessions enable row level security;
grant select on public.work_sessions to authenticated;
grant insert (id, task_id, start_lat, start_lng, start_accuracy, phone_started_at) on public.work_sessions to authenticated;
grant update (stop_kind, stop_lat, stop_lng, stop_accuracy, phone_stopped_at) on public.work_sessions to authenticated;

create policy "work sessions read own" on public.work_sessions for select to authenticated
  using (supervisor_id = (select auth.uid()));
create policy "work sessions read office" on public.work_sessions for select to authenticated
  using ((select private.has_role('planner', 'admin', 'manager', 'office', 'control')));
create policy "work sessions start" on public.work_sessions for insert to authenticated
  with check (supervisor_id = (select auth.uid()) and (select private.has_role('supervisor')));
create policy "work sessions stop" on public.work_sessions for update to authenticated
  using (supervisor_id = (select auth.uid()) and stopped_at is null)
  with check (supervisor_id = (select auth.uid()) and (select private.has_role('supervisor')));

-- 2) History actions for the field work
alter table public.task_events drop constraint task_events_action_check;
alter table public.task_events add constraint task_events_action_check
  check (action in ('create', 'edit', 'add_transformer', 'remove_transformer', 'cancel', 'assign', 'unassign', 'start', 'stop', 'finish'));

-- 3) Checks on starting and stopping
create function private.work_before_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid()); t public.tasks;
begin
  if tg_op = 'INSERT' then
    -- The same start sent twice (a resend from the phone): keep the first, quietly.
    if exists (select 1 from public.work_sessions s where s.id = new.id and s.supervisor_id = me) then return null; end if;
    new.supervisor_id := me;
    new.started_at := now();
    new.stopped_at := null; new.stop_kind := null; new.stop_lat := null; new.stop_lng := null; new.stop_accuracy := null; new.phone_stopped_at := null;
    if new.start_lat is null or new.start_lng is null then new.start_lat := null; new.start_lng := null; new.start_accuracy := null; end if;
    select * into t from public.tasks where id = new.task_id;
    if t.id is null or t.supervisor_id is distinct from me then raise exception 'This task is not yours.'; end if;
    if t.status not in ('assigned', 'in_progress') then raise exception 'This task cannot be started.'; end if;
    if t.task_date > (now() at time zone 'Asia/Baghdad')::date then raise exception 'This task is not for today.'; end if;
    if exists (select 1 from public.work_sessions s where s.supervisor_id = me and s.stopped_at is null) then
      raise exception 'Stop the work you started first.';
    end if;
    return new;
  end if;
  -- UPDATE: only stopping an open session
  if old.stopped_at is not null then raise exception 'This work is already stopped.'; end if;
  if new.stop_kind is null then raise exception 'Choose break or finished.'; end if;
  new.id := old.id; new.task_id := old.task_id; new.supervisor_id := old.supervisor_id; new.started_at := old.started_at;
  new.start_lat := old.start_lat; new.start_lng := old.start_lng; new.start_accuracy := old.start_accuracy; new.phone_started_at := old.phone_started_at;
  new.stopped_at := now();
  if new.stop_lat is null or new.stop_lng is null then new.stop_lat := null; new.stop_lng := null; new.stop_accuracy := null; end if;
  return new;
end;
$$;
revoke execute on function private.work_before_change() from public, anon, authenticated;
create trigger work_before_change before insert or update on public.work_sessions
  for each row execute function private.work_before_change();

-- 4) The task follows the work: start → in progress, finished → done; each step goes in the task's history.
create function private.work_after_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform set_config('app.field_work', 'on', true);
  if tg_op = 'INSERT' then
    update public.tasks set status = 'in_progress' where id = new.task_id and status = 'assigned';
    insert into public.task_events (task_id, action, changed_by) values (new.task_id, 'start', new.supervisor_id);
  elsif new.stop_kind = 'finish' then
    update public.tasks set status = 'done' where id = new.task_id;
    insert into public.task_events (task_id, action, changed_by) values (new.task_id, 'finish', new.supervisor_id);
  else
    insert into public.task_events (task_id, action, changed_by) values (new.task_id, 'stop', new.supervisor_id);
  end if;
  perform set_config('app.field_work', '', true);
  return null;
end;
$$;
revoke execute on function private.work_after_change() from public, anon, authenticated;
create trigger work_after_change after insert or update on public.work_sessions
  for each row execute function private.work_after_change();

-- 5) Tasks: in progress and done may now be set by the field work (above), never by the planner.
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
    if coalesce(current_setting('app.field_work', true), '') <> 'on' then
      raise exception 'The status follows the work in the field.';
    end if;
  end if;
  return new;
end;
$$;
