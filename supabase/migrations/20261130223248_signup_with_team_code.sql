-- Sign-up is locked with a team code. Applied 2026-11-30.
-- NOTE: the live team code is NOT stored in this file. After running this on a new project, set the real code with:
--   update private.app_secrets set value = '<the code>' where key = 'team_code';

create table private.app_secrets (key text primary key, value text not null);
revoke all on private.app_secrets from public, anon, authenticated;
insert into private.app_secrets (key, value) values ('team_code', 'CHANGE-ME-AFTER-RUNNING');

-- Refuse a sign-up that does not carry the team code
create function private.check_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare expected text;
begin
  select value into expected from private.app_secrets where key = 'team_code';
  if expected is null
     or lower(btrim(coalesce(new.raw_user_meta_data->>'team_code', ''))) <> lower(btrim(expected)) then
    raise exception 'invalid team code';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'team_code';
  return new;
end;
$$;
revoke execute on function private.check_signup() from public, anon, authenticated;

create trigger check_signup
  before insert on auth.users
  for each row execute function private.check_signup();

-- New profiles also take the team the person chose (only if it is a real team)
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role, team)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120),
    'supervisor',
    (select o.value from public.lookup_options o where o.kind = 'team' and o.value = new.raw_user_meta_data->>'team' limit 1)
  );
  return new;
end;
$$;

-- The sign-up page (signed out) may list the team names, nothing else
grant select on public.lookup_options to anon;
create policy "teams visible before sign-in" on public.lookup_options
  for select to anon using (kind = 'team');
