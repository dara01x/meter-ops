-- Client's request (2026-12-13): the supervisor types the top and bottom seal numbers next to their photos, and the office
-- reviewer exports them to Excel. Additive: two nullable text columns (old records are filled once from their seal photos and
-- marked "read from photo" so the reviewer can check them) and a flag. Digits only. The office may correct them in
-- Edit details like the other typed fields; saving there clears the flag.
alter table public.installations add column if not exists seal_top_no text;
alter table public.installations add column if not exists seal_bottom_no text;
alter table public.installations add column if not exists seal_from_photo boolean not null default false;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'installations_seal_top_no_digits') then
    alter table public.installations add constraint installations_seal_top_no_digits check (seal_top_no ~ '^[0-9]{3,15}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'installations_seal_bottom_no_digits') then
    alter table public.installations add constraint installations_seal_bottom_no_digits check (seal_bottom_no ~ '^[0-9]{3,15}$');
  end if;
end $$;

grant update (seal_top_no, seal_bottom_no, seal_from_photo) on public.installations to authenticated;
