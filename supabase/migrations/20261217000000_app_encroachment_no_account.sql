-- Phase 31 (approved design 2026-12-16): an encroachment customer has no account number. The full app's field form
-- may now send one typed by hand without an account, as the mini form already does. Only the app's branch changes
-- (records with a work task); the mini form's records return early and are not affected.
-- Everything else is the function as it was (20261211170000 / phase 16).
create or replace function private.installation_check()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  t public.tasks;
  c public.customers;
  late interval;
begin
  -- Nobody sends a record already reviewed: the office decides that (mini form and app alike).
  new.status := 'pending'; new.review_note := null; new.reviewed_by := null; new.reviewed_at := null;
  new.submitted_at := now();
  if new.work_task is null then
    new.source := 'mini';
    new.captured_at := null; new.phone_sent_at := null;
    return new; -- the mini form's records: its own rules, as before
  end if;

  -- The same record sent twice (the phone retried): keep the first, quietly.
  if exists (select 1 from public.installations i where i.client_id = new.client_id) then
    return null;
  end if;

  -- When the meter was saved: sent at once → now; sent late → now minus the delay; later than 3 days → unknown.
  late := private.late_by(new.captured_at, new.phone_sent_at);
  new.captured_at := case when late is null then now() when late <= interval '3 days' then now() - late else null end;

  select * into t from public.tasks where id = new.work_task;
  if not found or t.supervisor_id is distinct from (select auth.uid()) then
    raise exception 'This task is not yours.';
  end if;
  if t.status <> 'in_progress' and not (
       t.status = 'done' and new.captured_at is not null and exists (
         select 1 from public.work_sessions s
         where s.task_id = t.id and s.supervisor_id = t.supervisor_id
           and new.captured_at between s.started_at - interval '5 minutes' and coalesce(s.stopped_at, now()) + interval '5 minutes')) then
    raise exception 'Start work on this task first.';
  end if;
  if new.transformer_id is null or not exists (
    select 1 from public.task_transformers tt where tt.task_id = t.id and tt.transformer_id = new.transformer_id) then
    raise exception 'Choose one of the task''s transformers.';
  end if;
  if coalesce(btrim(new.technician), '') = '' then
    raise exception 'Type the technician name.';
  end if;
  if coalesce(new.new_serial, '') !~ '^[0-9]{5,20}$' then
    raise exception 'The new meter number must be digits only.';
  end if;
  if new.old_serial is not null and new.old_serial !~ '^[0-9]{1,20}$' then
    raise exception 'The old meter number must be digits only.';
  end if;
  if new.photo_new is null or new.photo_final is null or new.photo_seal_top is null
     or new.photo_seal_bottom is null or new.photo_coupon is null
     or (new.old_serial is not null and new.photo_old is null) then
    raise exception 'A required photo is missing.';
  end if;

  if new.customer_id is not null then
    select * into c from public.customers where id = new.customer_id;
    if coalesce(btrim(new.customer_account), '') = '' then new.customer_account := coalesce(c.account_no, ''); end if;
    if coalesce(btrim(new.customer_name), '') = '' then new.customer_name := c.name; end if;
  end if;
  -- An account is needed, except for an encroachment customer: from the network data, or marked so on the form
  -- (they have none; the name is then required, see private.installation_encroachment).
  if coalesce(btrim(new.customer_account), '') = '' and coalesce(c.kind, '') <> 'encroachment'
     and not coalesce(new.is_encroachment, false) then
    raise exception 'Type the customer''s account number.';
  end if;
  if new.customer_account <> '' and new.customer_account !~ '^[0-9]{1,20}$' then
    raise exception 'The account number must be digits only.';
  end if;

  -- Team, feeder, transformer and area come from the task, not from the phone.
  new.source := 'app';
  new.feeder_id := t.feeder_id;
  new.feeder := (select o.value from public.lookup_options o where o.id = t.feeder_id);
  new.transformer := (select o.value from public.lookup_options o where o.id = new.transformer_id);
  new.team := coalesce((select o.value from public.lookup_options o where o.id = t.team_id), new.team);
  if coalesce(btrim(new.area), '') = '' then new.area := t.area; end if;
  return new;
end;
$function$;
revoke execute on function private.installation_check() from public, anon, authenticated;
