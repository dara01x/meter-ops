-- Phase 4 fix: a switched-off account was banned "for ever" (infinity), which the sign-in service cannot read,
-- so the person saw "Database error querying schema" instead of "account switched off". Use a far date instead.
create or replace function private.guard_profile_update()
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
    update auth.users set banned_until = case when new.active then null else '2999-12-31 00:00:00+00'::timestamptz end where id = new.id;
  end if;
  if new.avatar_path is distinct from old.avatar_path then
    insert into public.profile_changes (profile_id, changed_by, field, old_value, new_value)
      values (new.id, me, 'photo', case when old.avatar_path is null then null else 'photo' end, case when new.avatar_path is null then null else 'photo' end);
  end if;
  return new;
end;
$$;
