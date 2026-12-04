-- Phase 4 (approved by Dara 2026-12-04): users page, switching accounts off, new passwords, history, profile photos.
-- Additive only: the mini form keeps working.

-- 1) New account fields
alter table public.profiles
  add column if not exists email text,
  add column if not exists active boolean not null default true,
  add column if not exists avatar_path text;

update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is distinct from u.email;

-- New accounts also keep their email (same function as before, plus the email)
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role, team, email)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120),
    'supervisor',
    (select o.value from public.lookup_options o where o.kind = 'team' and o.value = new.raw_user_meta_data->>'team' limit 1),
    new.email
  );
  return new;
end;
$$;

-- A changed email follows into profiles
create function private.sync_profile_email()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;
revoke execute on function private.sync_profile_email() from public, anon, authenticated;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_profile_email();

-- 2) A switched-off account has no role anywhere (the next tables' rules use has_role)
create or replace function private.has_role(variadic roles text[])
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.role = any(roles) and p.active from public.profiles p where p.id = (select auth.uid())), false)
$$;

-- 3) History of account changes (only the administrator reads it; only the database writes it)
create table public.profile_changes (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  changed_by uuid references auth.users(id) on delete set null,
  field text not null check (field in ('role', 'team', 'active', 'photo', 'password')),
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);
create index profile_changes_profile_idx on public.profile_changes (profile_id, created_at desc);
create index profile_changes_changed_by_idx on public.profile_changes (changed_by);
alter table public.profile_changes enable row level security;
grant select on public.profile_changes to authenticated;
create policy "history read by admin" on public.profile_changes
  for select to authenticated using ((select private.has_role('admin')));

-- 4) Who may change what on an account, history, and switching sign-in off/on
grant update (role, team, active, avatar_path) on public.profiles to authenticated;
create policy "admin edits other accounts" on public.profiles
  for update to authenticated
  using ((select private.has_role('admin')) and id <> (select auth.uid()))
  with check ((select private.has_role('admin')) and id <> (select auth.uid()));
create policy "own photo" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create function private.guard_profile_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid());
begin
  -- Changes made by the database itself (no signed-in person) are allowed and not logged.
  if me is null then return new; end if;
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
    update auth.users set banned_until = case when new.active then null else 'infinity'::timestamptz end where id = new.id;
  end if;
  if new.avatar_path is distinct from old.avatar_path then
    insert into public.profile_changes (profile_id, changed_by, field, old_value, new_value)
      values (new.id, me, 'photo', case when old.avatar_path is null then null else 'photo' end, case when new.avatar_path is null then null else 'photo' end);
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_profile_update() from public, anon, authenticated;
create trigger guard_profile_update before update on public.profiles
  for each row execute function private.guard_profile_update();

-- 5) The administrator sets a new password. A row inserted here is turned into the new password and never stored.
create table public.password_resets (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  new_password text not null
);
alter table public.password_resets enable row level security;
grant insert on public.password_resets to authenticated;
create policy "admin sets passwords" on public.password_resets
  for insert to authenticated with check ((select private.has_role('admin')));

create function private.apply_password_reset()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not private.has_role('admin') then raise exception 'Only the administrator sets passwords.'; end if;
  if length(new.new_password) < 8 then raise exception 'The password must have at least 8 characters.'; end if;
  update auth.users set encrypted_password = extensions.crypt(new.new_password, extensions.gen_salt('bf')), updated_at = now()
    where id = new.profile_id;
  insert into public.profile_changes (profile_id, changed_by, field) values (new.profile_id, (select auth.uid()), 'password');
  return null; -- the row (and the password in it) is never kept
end;
$$;
revoke execute on function private.apply_password_reset() from public, anon, authenticated;
create trigger apply_password_reset before insert on public.password_resets
  for each row execute function private.apply_password_reset();

-- 6) Profile photos: a private store; signed-in people can see them, each person changes only their own,
--    the administrator can remove any.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "avatars read by signed-in" on storage.objects
  for select to authenticated using (bucket_id = 'avatars');
create policy "avatars upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars change own" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars delete own or admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.has_role('admin'))));
