-- Client's edits to the mini field form (approved by Dara 2026-12-06):
-- 1) The task ID is no longer typed: each new installation gets INS-0001, INS-0002… automatically.
--    Records saved before keep the ID that was typed.
-- 2) Three optional photos: bottom seal, top seal, coupon (قسيمة).
-- Additive: one sequence, one trigger, three nullable columns.

create sequence private.installation_code_seq;

create function private.installation_code()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(btrim(new.task_id), '') = '' then
    new.task_id := 'INS-' || lpad(nextval('private.installation_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;
revoke execute on function private.installation_code() from public, anon, authenticated;
create trigger installation_code before insert on public.installations
  for each row execute function private.installation_code();

alter table public.installations
  add column photo_seal_bottom text,
  add column photo_seal_top text,
  add column photo_coupon text;
