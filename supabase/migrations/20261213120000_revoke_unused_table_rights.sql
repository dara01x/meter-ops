-- Remove table rights nobody uses (found in the phase 30 test, 2026-12-13).
-- Postgres's defaults gave signed-out visitors (anon) and signed-in users (authenticated) TRUNCATE, REFERENCES, TRIGGER
-- and MAINTAIN on every table made by our migrations. They cannot be used through the web API, and no screen needs them:
-- the apps only read, add and change rows, which RLS and the column grants control. This removes only those four rights,
-- on every table and view in public, and stops new tables from getting them. SELECT, INSERT, UPDATE and DELETE grants are
-- not touched (the mini form keeps everything it uses, including signed-out reading of lookup_options at sign-up).
-- service_role (server only) keeps its rights.

revoke truncate, references, trigger, maintain on all tables in schema public from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables from anon, authenticated;
