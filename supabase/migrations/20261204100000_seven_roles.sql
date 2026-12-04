-- Phase 3 (approved by Dara 2026-12-04): the accounts table accepts the 7 roles of the contract.
-- The mini form's 3 roles stay exactly as they are ('office' is the office reviewer), so it keeps working.
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('supervisor', 'office', 'admin', 'planner', 'control', 'engineer', 'manager'));

-- Role check for the tables of the next phases, e.g. using ((select private.has_role('planner', 'admin'))).
-- Lives in the private schema (not reachable through the API).
create function private.has_role(variadic roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.role from public.profiles p where p.id = (select auth.uid())) = any(roles), false)
$$;
revoke execute on function private.has_role(text[]) from public, anon;
grant execute on function private.has_role(text[]) to authenticated;
