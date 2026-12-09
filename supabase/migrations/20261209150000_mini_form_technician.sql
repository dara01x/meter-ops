-- Client's request (2026-12-09): the technician's (الفني) name is typed on every installation.
-- Additive: one nullable text column (old records have none; the form requires it for new ones),
-- and the office may correct it like the other typed details.
alter table public.installations add column if not exists technician text;
grant update (technician) on public.installations to authenticated;
