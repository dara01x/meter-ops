-- Client's edit to the mini field form (asked for 2026-12-06): the new meter's initial reading is no longer asked.
-- New records leave it empty; records saved before keep theirs.
alter table public.installations alter column new_reading drop not null;
