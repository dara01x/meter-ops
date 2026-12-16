-- The administrator adds people from the Users page (2026-12-16). The full app has no sign-up any more;
-- the mini form keeps its own sign-up with the team code until the switch, so nothing here changes it.
-- Also: the administrator may upload a photo for anyone (before, only for themself).

-- 1. Add a person: email + password account, already confirmed, with name, role and team.
create or replace function private.admin_create_user(p_email text, p_name text, p_role text, p_team text, p_password text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_name, ''));
  v_team text := nullif(btrim(coalesce(p_team, '')), '');
  v_code text;
begin
  if not private.has_role('admin') then raise exception 'Only the administrator adds people.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad email'; end if;
  if length(v_name) < 2 or length(v_name) > 120 then raise exception 'bad name'; end if;
  if p_role is null or p_role not in ('planner', 'supervisor', 'office', 'control', 'engineer', 'manager', 'payments', 'viewer', 'admin') then
    raise exception 'bad role';
  end if;
  if v_team is not null and not exists (select 1 from public.lookup_options o where o.kind = 'team' and o.active and o.value = v_team) then
    raise exception 'bad team';
  end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'The password must have at least 8 characters.'; end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then raise exception 'email used'; end if;

  -- The sign-up check (private.check_signup) wants the team code; it removes it again before saving.
  select value into v_code from private.app_secrets where key = 'team_code';

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    jsonb_build_object('full_name', v_name, 'team', v_team, 'team_code', v_code),
    now(), now(), '', '', '', '', '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, 'email',
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false), now(), now());

  -- The profile was made by private.handle_new_user as a supervisor; give it the chosen role and team.
  update public.profiles set role = p_role, team = v_team where id = v_id;
  -- A new person starts with an empty history (the role/team lines just written are not real changes).
  delete from public.profile_changes where profile_id = v_id;
  return v_id;
end;
$$;
revoke execute on function private.admin_create_user(text, text, text, text, text) from public, anon;
grant execute on function private.admin_create_user(text, text, text, text, text) to authenticated;

create or replace function public.admin_create_user(p_email text, p_name text, p_role text, p_team text, p_password text)
returns uuid
language sql
security invoker
set search_path = ''
as $$ select private.admin_create_user(p_email, p_name, p_role, p_team, p_password); $$;
revoke execute on function public.admin_create_user(text, text, text, text, text) from public, anon;
grant execute on function public.admin_create_user(text, text, text, text, text) to authenticated;

-- 2. The administrator may upload a photo into anyone's folder.
create policy "avatars upload by admin" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (select private.has_role('admin')));
