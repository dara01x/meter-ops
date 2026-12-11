-- Phase 16 (approved by Dara 2026-12-11): the field screens work without internet; the phone keeps an
-- outbox and sends it when the internet returns. Additive only: new nullable columns, an index, a read
-- function, and the two check triggers learn to take a late record's time from the phone.
-- The mini form is not affected: its records keep the server's time and "pending" as before.
--
-- How a late time is worked out: the phone sends the time of the action AND its own clock at the moment
-- of sending. The difference is how late the record is, measured on one clock, so a phone clock that is
-- wrong does not matter: the database takes (its own time now) minus (that difference).

-- 1) Work sessions: arrival times, the phone's clock at sending, and a "sent late" mark.
alter table public.work_sessions
  add column phone_start_sent_at timestamptz,
  add column phone_stop_sent_at timestamptz,
  add column start_received_at timestamptz,
  add column stop_received_at timestamptz,
  add column sent_late boolean not null default false;
grant insert (phone_start_sent_at) on public.work_sessions to authenticated;
grant update (phone_stop_sent_at) on public.work_sessions to authenticated;

-- 2) Installations: when the meter was saved on the phone (null for the mini form), and the phone's clock at sending.
--    The table's insert grant already covers new columns; the office's update grant does not.
alter table public.installations
  add column captured_at timestamptz,
  add column phone_sent_at timestamptz;

-- 3) How late a record is: the gap between the action and the sending, both on the phone's clock.
--    Null when it cannot be told (a time missing, or sent "before" it happened).
create or replace function private.late_by(p_event timestamptz, p_sent timestamptz)
returns interval language sql immutable set search_path = ''
as $$ select case when p_event is null or p_sent is null or p_sent < p_event then null else p_sent - p_event end $$;
revoke execute on function private.late_by(timestamptz, timestamptz) from public, anon, authenticated;

-- 4) Start and stop: the phone's time is taken for a late record (more than 2 minutes, up to 3 days),
--    and the session is marked "sent late". Later than 3 days: the server's time, still marked.
create or replace function private.work_before_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid()); t public.tasks; late interval;
begin
  if tg_op = 'INSERT' then
    -- The same start sent twice (a resend from the phone): keep the first, quietly.
    if exists (select 1 from public.work_sessions s where s.id = new.id and s.supervisor_id = me) then return null; end if;
    new.supervisor_id := me;
    new.start_received_at := now();
    new.started_at := now();
    new.sent_late := false;
    late := private.late_by(new.phone_started_at, new.phone_start_sent_at);
    if late > interval '2 minutes' then
      new.sent_late := true;
      if late <= interval '3 days' then new.started_at := now() - late; end if;
    end if;
    new.stopped_at := null; new.stop_kind := null; new.stop_lat := null; new.stop_lng := null; new.stop_accuracy := null;
    new.phone_stopped_at := null; new.phone_stop_sent_at := null; new.stop_received_at := null;
    if new.start_lat is null or new.start_lng is null then new.start_lat := null; new.start_lng := null; new.start_accuracy := null; end if;
    select * into t from public.tasks where id = new.task_id;
    if t.id is null or t.supervisor_id is distinct from me then raise exception 'This task is not yours.'; end if;
    if t.status not in ('assigned', 'in_progress') then raise exception 'This task cannot be started.'; end if;
    if t.task_date > (now() at time zone 'Asia/Baghdad')::date then raise exception 'This task is not for today.'; end if;
    if exists (select 1 from public.work_sessions s where s.supervisor_id = me and s.stopped_at is null) then
      raise exception 'Stop the work you started first.';
    end if;
    -- A late start cannot begin before the end of this supervisor's last work.
    if new.started_at < coalesce((select max(s.stopped_at) from public.work_sessions s where s.supervisor_id = me), '-infinity') then
      new.started_at := (select max(s.stopped_at) from public.work_sessions s where s.supervisor_id = me);
    end if;
    return new;
  end if;
  -- UPDATE: only stopping an open session
  if old.stopped_at is not null then raise exception 'This work is already stopped.'; end if;
  if new.stop_kind is null then raise exception 'Choose break or finished.'; end if;
  new.id := old.id; new.task_id := old.task_id; new.supervisor_id := old.supervisor_id; new.started_at := old.started_at;
  new.start_lat := old.start_lat; new.start_lng := old.start_lng; new.start_accuracy := old.start_accuracy; new.phone_started_at := old.phone_started_at;
  new.phone_start_sent_at := old.phone_start_sent_at; new.start_received_at := old.start_received_at; new.sent_late := old.sent_late;
  new.stop_received_at := now();
  new.stopped_at := now();
  late := private.late_by(new.phone_stopped_at, new.phone_stop_sent_at);
  if late > interval '2 minutes' then
    new.sent_late := true;
    if late <= interval '3 days' then new.stopped_at := greatest(old.started_at, now() - late); end if;
  end if;
  if new.stop_lat is null or new.stop_lng is null then new.stop_lat := null; new.stop_lng := null; new.stop_accuracy := null; end if;
  return new;
end;
$$;

-- 5) Installations: keep the phone's capture time (corrected as above, up to 3 days), and accept a record for a
--    finished task when it was saved during that task's work (a record that needed a fix, sent again later).
create or replace function private.installation_check()
returns trigger language plpgsql security definer set search_path = ''
as $$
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
  -- An account is needed, except for an encroachment customer from the network data (they have none).
  if coalesce(btrim(new.customer_account), '') = '' and coalesce(c.kind, '') <> 'encroachment' then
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
$$;

-- 6) The customers of a task's area, kept on the phone for offline work: every customer within about 400 m of
--    one of the task's transformers (by position; the file's customer → transformer link is not used, see
--    question 9). No phone numbers. At most 4,000.
create index if not exists customers_place_idx on public.customers (latitude, longitude);

create or replace function private.form_task_customers(p_task uuid)
returns json language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.tasks t where t.id = p_task
                 and (t.supervisor_id = (select auth.uid()) or private.has_role('admin', 'planner', 'office'))) then
    raise exception 'This task is not yours.';
  end if;
  return (select coalesce(json_agg(x), '[]') from (
    select c.id, c.name, c.account_no, c.meter_no, c.kind, c.category, c.latitude as lat, c.longitude as lng,
      (select i.task_id from public.installations i
        where i.customer_id = c.id or (c.account_no is not null and btrim(i.customer_account) = c.account_no)
        order by i.submitted_at desc limit 1) as installed
    from public.customers c
    where exists (
      select 1 from public.task_transformers tt
      join public.transformer_details d on d.transformer_id = tt.transformer_id
      where tt.task_id = p_task and d.latitude is not null and d.longitude is not null
        and c.latitude between d.latitude - 0.0036 and d.latitude + 0.0036
        and c.longitude between d.longitude - 0.0043 and d.longitude + 0.0043)
    order by c.id
    limit 4000) x);
end;
$$;
revoke execute on function private.form_task_customers(uuid) from public, anon;
grant execute on function private.form_task_customers(uuid) to authenticated;

create or replace function public.form_task_customers(p_task uuid) returns json
  language sql stable security invoker set search_path = '' as $$ select private.form_task_customers(p_task) $$;
revoke execute on function public.form_task_customers(uuid) from public, anon;
grant execute on function public.form_task_customers(uuid) to authenticated;
