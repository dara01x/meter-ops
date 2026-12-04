-- Phase 9 (approved by Dara 2026-12-04): the planner creates installation tasks.
-- Additive: new tables only. Phase 10 adds the team, the supervisor and more statuses.

create sequence private.task_code_seq;

-- 1) Tasks
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  task_date date not null,
  area text not null check (length(btrim(area)) between 1 and 120),
  feeder_id bigint not null references public.lookup_options(id) on delete restrict,
  task_type text not null default 'install' check (task_type in ('install')),
  target integer not null check (target between 1 and 5000),
  priority text not null default 'normal' check (priority in ('normal', 'high', 'urgent')),
  notes text check (notes is null or length(notes) <= 500),
  status text not null default 'waiting' check (status in ('waiting', 'cancelled')),
  cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 300),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_date_idx on public.tasks (task_date);
create index tasks_feeder_idx on public.tasks (feeder_id);
create index tasks_created_by_idx on public.tasks (created_by);

-- 2) The transformers of each task
create table public.task_transformers (
  task_id uuid not null references public.tasks(id) on delete cascade,
  transformer_id bigint not null references public.lookup_options(id) on delete restrict,
  primary key (task_id, transformer_id)
);
create index task_transformers_tr_idx on public.task_transformers (transformer_id);

-- 3) History (written only by the database)
create table public.task_events (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks(id) on delete cascade,
  action text not null check (action in ('create', 'edit', 'add_transformer', 'remove_transformer', 'cancel')),
  field text,
  old_value text,
  new_value text,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index task_events_task_idx on public.task_events (task_id, created_at desc);
create index task_events_changed_by_idx on public.task_events (changed_by);

-- 4) Who may do what: planner and administrator write; manager, office reviewer and control room read.
alter table public.tasks enable row level security;
alter table public.task_transformers enable row level security;
alter table public.task_events enable row level security;

grant select, insert on public.tasks to authenticated;
grant update (task_date, area, feeder_id, target, priority, notes, status, cancel_reason) on public.tasks to authenticated;
grant select, insert, delete on public.task_transformers to authenticated;
grant select on public.task_events to authenticated;

create policy "tasks read" on public.tasks for select to authenticated
  using ((select private.has_role('planner', 'admin', 'manager', 'office', 'control')));
create policy "tasks create" on public.tasks for insert to authenticated
  with check ((select private.has_role('planner', 'admin')));
create policy "tasks edit" on public.tasks for update to authenticated
  using ((select private.has_role('planner', 'admin')))
  with check ((select private.has_role('planner', 'admin')));

create policy "task transformers read" on public.task_transformers for select to authenticated
  using ((select private.has_role('planner', 'admin', 'manager', 'office', 'control')));
create policy "task transformers add" on public.task_transformers for insert to authenticated
  with check ((select private.has_role('planner', 'admin')));
create policy "task transformers remove" on public.task_transformers for delete to authenticated
  using ((select private.has_role('planner', 'admin')));

create policy "task history read" on public.task_events for select to authenticated
  using ((select private.has_role('planner', 'admin', 'manager', 'office', 'control')));

-- 5) Checks and history on tasks
create function private.task_before_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.area := btrim(new.area);
  new.notes := nullif(btrim(coalesce(new.notes, '')), '');
  if not exists (select 1 from public.lookup_options f where f.id = new.feeder_id and f.kind = 'feeder') then
    raise exception 'Choose a feeder.';
  end if;
  if tg_op = 'INSERT' then
    new.code := 'T-' || lpad(nextval('private.task_code_seq')::text, 4, '0');
    new.created_by := (select auth.uid());
    new.status := 'waiting';
    new.cancel_reason := null;
    return new;
  end if;
  if old.status = 'cancelled' then raise exception 'A cancelled task cannot be changed.'; end if;
  if new.status = 'cancelled' and length(btrim(coalesce(new.cancel_reason, ''))) = 0 then
    raise exception 'Give the reason for cancelling.';
  end if;
  if new.status = 'waiting' then new.cancel_reason := null; end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.task_before_change() from public, anon, authenticated;
create trigger task_before_change before insert or update on public.tasks
  for each row execute function private.task_before_change();

create function private.task_log()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.task_events (task_id, action, changed_by) values (new.id, 'create', me);
    return null;
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    insert into public.task_events (task_id, action, new_value, changed_by) values (new.id, 'cancel', new.cancel_reason, me);
    return null;
  end if;
  if new.task_date <> old.task_date then
    insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'date', old.task_date::text, new.task_date::text, me);
  end if;
  if new.area <> old.area then
    insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'area', old.area, new.area, me);
  end if;
  if new.feeder_id <> old.feeder_id then
    insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'feeder',
      (select f.value from public.lookup_options f where f.id = old.feeder_id), (select f.value from public.lookup_options f where f.id = new.feeder_id), me);
  end if;
  if new.target <> old.target then
    insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'target', old.target::text, new.target::text, me);
  end if;
  if new.priority <> old.priority then
    insert into public.task_events (task_id, action, field, old_value, new_value, changed_by) values (new.id, 'edit', 'priority', old.priority, new.priority, me);
  end if;
  if new.notes is distinct from old.notes then
    insert into public.task_events (task_id, action, field, changed_by) values (new.id, 'edit', 'notes', me);
  end if;
  return null;
end;
$$;
revoke execute on function private.task_log() from public, anon, authenticated;
create trigger task_log after insert or update on public.tasks
  for each row execute function private.task_log();

-- 6) Checks and history on a task's transformers (not logged while the task is being created)
create function private.task_transformer_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare t public.tasks; tr_name text;
begin
  select * into t from public.tasks where id = coalesce(new.task_id, old.task_id);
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
revoke execute on function private.task_transformer_change() from public, anon, authenticated;
create trigger task_transformer_change before insert or delete on public.task_transformers
  for each row execute function private.task_transformer_change();

-- 7) Save a task and its transformers in one step (runs with the caller's own rights and rules)
create function public.save_task(
  p_id uuid, p_date date, p_area text, p_feeder bigint, p_target integer, p_priority text, p_notes text, p_transformers bigint[]
) returns text
language plpgsql security invoker set search_path = ''
as $$
declare tid uuid := p_id; tcode text;
begin
  if coalesce(array_length(p_transformers, 1), 0) = 0 then raise exception 'Choose at least one transformer.'; end if;
  if tid is null then
    insert into public.tasks (code, task_date, area, feeder_id, target, priority, notes)
      values ('', p_date, p_area, p_feeder, p_target, p_priority, p_notes) returning id, code into tid, tcode;
  else
    update public.tasks set task_date = p_date, area = p_area, feeder_id = p_feeder, target = p_target, priority = p_priority, notes = p_notes
      where id = tid returning code into tcode;
    if tcode is null then raise exception 'Task not found.'; end if;
    delete from public.task_transformers where task_id = tid and transformer_id <> all (p_transformers);
  end if;
  insert into public.task_transformers (task_id, transformer_id)
    select tid, x from unnest(p_transformers) x on conflict do nothing;
  return tcode;
end;
$$;
revoke execute on function public.save_task(uuid, date, text, bigint, integer, text, text, bigint[]) from public, anon;
grant execute on function public.save_task(uuid, date, text, bigint, integer, text, text, bigint[]) to authenticated;
