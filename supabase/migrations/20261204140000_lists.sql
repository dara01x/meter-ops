-- Phase 5 (approved by Dara 2026-12-04): the Lists page — teams, feeders and transformers.
-- Additive: the same lookup_options table the mini form reads; hidden items leave the pickers but old records keep them.

-- 1) New fields: shown/hidden, the feeder a transformer belongs to, last change
alter table public.lookup_options
  add column if not exists active boolean not null default true,
  add column if not exists feeder_id bigint references public.lookup_options(id) on delete restrict,
  add column if not exists updated_at timestamptz not null default now();
alter table public.lookup_options add constraint lookup_options_feeder_only_transformers check (feeder_id is null or kind = 'transformer');
alter table public.lookup_options add constraint lookup_options_value_length check (length(btrim(value)) between 1 and 80);
create index if not exists lookup_options_feeder_idx on public.lookup_options (feeder_id);
-- A name may not repeat in its list, whatever its spaces or capitals.
create unique index if not exists lookup_options_kind_name_key on public.lookup_options (kind, lower(btrim(value)));

grant select (active, feeder_id, updated_at) on public.lookup_options to anon, authenticated;
grant insert (active, feeder_id) on public.lookup_options to authenticated;
grant update (value, active, feeder_id) on public.lookup_options to authenticated;

-- 2) Who may do what
drop policy if exists "teams visible before sign-in" on public.lookup_options;
create policy "teams visible before sign-in" on public.lookup_options
  for select to anon using (kind = 'team' and active);
drop policy if exists "lookup read" on public.lookup_options;
create policy "lookup read" on public.lookup_options
  for select to authenticated using (active or (select private.has_role('admin')));
create policy "admin edits lists" on public.lookup_options
  for update to authenticated
  using ((select private.has_role('admin')))
  with check ((select private.has_role('admin')));

-- 3) History of list changes (only the administrator reads it; only the database writes it)
create table public.list_changes (
  id bigint generated always as identity primary key,
  option_id bigint references public.lookup_options(id) on delete set null,
  kind text not null,
  action text not null check (action in ('add', 'rename', 'hide', 'show', 'feeder', 'delete')),
  old_value text,
  new_value text,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index list_changes_option_idx on public.list_changes (option_id, created_at desc);
create index list_changes_changed_by_idx on public.list_changes (changed_by);
alter table public.list_changes enable row level security;
grant select on public.list_changes to authenticated;
create policy "list history read by admin" on public.list_changes
  for select to authenticated using ((select private.has_role('admin')));

-- 4) Checks before a change: tidy the name, a transformer's feeder must be a feeder, a team's members follow a rename
create function private.lookup_before_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.value := btrim(new.value);
  if new.feeder_id is not null and not exists (select 1 from public.lookup_options f where f.id = new.feeder_id and f.kind = 'feeder') then
    raise exception 'A transformer must belong to a feeder.';
  end if;
  if tg_op = 'UPDATE' then
    if new.kind <> old.kind then raise exception 'An item cannot move to another list.'; end if;
    new.updated_at := now();
    if new.kind = 'team' and new.value <> old.value then
      perform set_config('app.team_rename', 'on', true);
      update public.profiles set team = new.value where team = old.value;
      perform set_config('app.team_rename', 'off', true);
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.lookup_before_change() from public, anon, authenticated;
create trigger lookup_before_change before insert or update on public.lookup_options
  for each row execute function private.lookup_before_change();

-- 5) Only an item never used may be deleted (hide it otherwise)
create function private.lookup_before_delete()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (old.kind = 'team' and (exists (select 1 from public.profiles p where p.team = old.value)
                             or exists (select 1 from public.installations i where i.team = old.value)))
     or (old.kind = 'feeder' and (exists (select 1 from public.lookup_options t where t.feeder_id = old.id)
                                  or exists (select 1 from public.installations i where i.feeder = old.value)))
     or (old.kind = 'transformer' and exists (select 1 from public.installations i where i.transformer = old.value)) then
    raise exception 'This item is in use. Hide it instead.';
  end if;
  return old;
end;
$$;
revoke execute on function private.lookup_before_delete() from public, anon, authenticated;
create trigger lookup_before_delete before delete on public.lookup_options
  for each row execute function private.lookup_before_delete();

-- 6) Write the history
create function private.lookup_log()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid());
begin
  if me is null then return null; end if;
  if tg_op = 'INSERT' then
    insert into public.list_changes (option_id, kind, action, new_value, changed_by) values (new.id, new.kind, 'add', new.value, me);
  elsif tg_op = 'DELETE' then
    insert into public.list_changes (option_id, kind, action, old_value, changed_by) values (null, old.kind, 'delete', old.value, me);
  else
    if new.value <> old.value then
      insert into public.list_changes (option_id, kind, action, old_value, new_value, changed_by) values (new.id, new.kind, 'rename', old.value, new.value, me);
    end if;
    if new.active <> old.active then
      insert into public.list_changes (option_id, kind, action, changed_by) values (new.id, new.kind, case when new.active then 'show' else 'hide' end, me);
    end if;
    if new.feeder_id is distinct from old.feeder_id then
      insert into public.list_changes (option_id, kind, action, old_value, new_value, changed_by) values (new.id, new.kind, 'feeder',
        (select f.value from public.lookup_options f where f.id = old.feeder_id), (select f.value from public.lookup_options f where f.id = new.feeder_id), me);
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function private.lookup_log() from public, anon, authenticated;
create trigger lookup_log after insert or update or delete on public.lookup_options
  for each row execute function private.lookup_log();

-- 7) Where each item is used (read with the reader's own rights)
create view public.list_usage with (security_invoker = true) as
select o.id,
  (select count(*) from public.profiles p where o.kind = 'team' and p.team = o.value)::int as people,
  (select count(*) from public.installations i
     where (o.kind = 'team' and i.team = o.value) or (o.kind = 'feeder' and i.feeder = o.value) or (o.kind = 'transformer' and i.transformer = o.value))::int as installations,
  (select count(*) from public.lookup_options t where t.feeder_id = o.id)::int as transformers
from public.lookup_options o;
revoke all on public.list_usage from anon;
grant select on public.list_usage to authenticated;

-- 8) New accounts can only join a team that is shown; a renamed team moves its members
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role, team, email)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120),
    'supervisor',
    (select o.value from public.lookup_options o where o.kind = 'team' and o.active and o.value = new.raw_user_meta_data->>'team' limit 1),
    new.email
  );
  return new;
end;
$$;

create or replace function private.guard_profile_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid());
begin
  -- Changes made by the database itself (no signed-in person) are allowed and not logged.
  if me is null then return new; end if;
  -- A team renamed on the Lists page moves its members with it (set only by private.lookup_before_change).
  if current_setting('app.team_rename', true) = 'on' then return new; end if;
  -- Your own account: only the photo. Other accounts: administrators only (the policy checks that too).
  if new.id = me and (new.role is distinct from old.role or new.team is distinct from old.team or new.active is distinct from old.active) then
    raise exception 'You cannot change your own role, team or status.';
  end if;
  if new.id <> me and not private.has_role('admin') then
    raise exception 'Only the administrator changes other accounts.';
  end if;
  if new.role is distinct from old.role then
    insert into public.profile_changes (profile_id, changed_by, field, old_value, new_value) values (new.id, me, 'role', old.role, new.role);
  end if;
  if new.team is distinct from old.team then
    insert into public.profile_changes (profile_id, changed_by, field, old_value, new_value) values (new.id, me, 'team', old.team, new.team);
  end if;
  if new.active is distinct from old.active then
    insert into public.profile_changes (profile_id, changed_by, field, old_value, new_value) values (new.id, me, 'active', old.active::text, new.active::text);
    -- Switched off: the sign-in service refuses them (in this app and the mini form). Switched on: allowed again.
    update auth.users set banned_until = case when new.active then null else '2999-12-31 00:00:00+00'::timestamptz end where id = new.id;
  end if;
  if new.avatar_path is distinct from old.avatar_path then
    insert into public.profile_changes (profile_id, changed_by, field, old_value, new_value)
      values (new.id, me, 'photo', case when old.avatar_path is null then null else 'photo' end, case when new.avatar_path is null then null else 'photo' end);
  end if;
  return new;
end;
$$;
