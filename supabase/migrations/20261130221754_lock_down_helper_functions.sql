-- Move the role helper out of the public API and close a Supabase helper function. Applied 2026-11-30.
create schema if not exists private;
grant usage on schema private to authenticated;
alter function public.my_role() set schema private;
revoke execute on function private.my_role() from public, anon;
grant execute on function private.my_role() to authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
