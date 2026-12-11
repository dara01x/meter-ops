-- Phases 18-20: office review (design docs/artifacts/phase-18-office-review.html, approved 2026-12-11).
-- Additive only. The mini form keeps working as it is: its reviews and edits are now also written to the
-- meter's history, and its records get the automatic checks too.

-- 1. New columns on installations (nobody writes them directly: no grants; triggers and functions do).
alter table public.installations
  add column checks jsonb not null default '[]'::jsonb,   -- warnings found by the database, e.g. [{"k":"far","m":86}]
  add column return_reasons text[],                       -- why the office returned it (while returned)
  add column retake_photos text[],                        -- photos the office wants taken again (while returned)
  add column resent_at timestamptz;                       -- last time the supervisor fixed and sent it again

alter table public.installations
  add constraint installations_return_reasons_check
    check (return_reasons <@ array['photo','serial','customer','reading','far','other']::text[]),
  add constraint installations_retake_photos_check
    check (retake_photos <@ array['old','new','final','seal_bottom','seal_top','coupon']::text[]);

-- 2. Distance in metres between two points (good enough below a few km).
create or replace function private.dist_m(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns float8 language sql immutable set search_path = '' as $$
  select 6371000 * sqrt(power(radians(lat2 - lat1), 2) + power(cos(radians((lat1 + lat2) / 2)) * radians(lng2 - lng1), 2))
$$;
revoke execute on function private.dist_m(float8, float8, float8, float8) from public, anon, authenticated;

-- 3. The automatic checks. Warnings only: the hard rules are refused at saving (photos, duplicate number, digits).
create or replace function private.review_flags(i public.installations)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  f jsonb := '[]'::jsonb;
  acc text := btrim(coalesce(i.customer_account, ''));
  c record;
  d float8;
  other text;
  t_at timestamptz := coalesce(i.captured_at, i.submitted_at);
  h int;
begin
  -- Meter number not 11 digits (allowed at saving with "Send anyway").
  if length(btrim(coalesce(i.new_serial, ''))) <> 11 then
    f := f || jsonb_build_object('k', 'serial', 'n', length(btrim(coalesce(i.new_serial, ''))));
  end if;
  -- Account not in the network data.
  if acc <> '' and not exists (select 1 from public.customers x where x.account_no = acc) then
    f := f || jsonb_build_object('k', 'account');
  end if;
  -- Far from the customer's position in the network data.
  select x.latitude, x.longitude into c from public.customers x
   where (i.customer_id is not null and x.id = i.customer_id) or (i.customer_id is null and acc <> '' and x.account_no = acc)
   order by x.id limit 1;
  if found and c.latitude is not null and i.latitude is not null then
    d := private.dist_m(i.latitude, i.longitude, c.latitude, c.longitude);
    if d > 100 then f := f || jsonb_build_object('k', 'far', 'm', round(d)); end if;
  end if;
  -- Location accuracy worse than 50 m.
  if i.gps_accuracy_m > 50 then
    f := f || jsonb_build_object('k', 'gps', 'm', round(i.gps_accuracy_m));
  end if;
  -- Another meter for the same customer.
  select o.task_id into other from public.installations o
   where o.id <> i.id
     and ((i.customer_id is not null and o.customer_id = i.customer_id) or (acc <> '' and btrim(o.customer_account) = acc))
   order by o.submitted_at limit 1;
  if other is not null then f := f || jsonb_build_object('k', 'other', 'code', other); end if;
  -- Odd hour (Iraq time): before 6 am or from 9 pm.
  h := extract(hour from (t_at at time zone 'Asia/Baghdad'))::int;
  if h < 6 or h >= 21 then
    f := f || jsonb_build_object('k', 'hour', 'at', to_char(t_at at time zone 'Asia/Baghdad', 'HH24:MI'));
  end if;
  -- The full app only: sent late, outside the work time, outside the task area.
  if i.work_task is not null then
    if i.captured_at is null then
      f := f || jsonb_build_object('k', 'late');
    elsif i.submitted_at - i.captured_at > interval '2 minutes' then
      f := f || jsonb_build_object('k', 'late', 'min', round(extract(epoch from i.submitted_at - i.captured_at) / 60));
    end if;
    if i.captured_at is not null and not exists (
      select 1 from public.work_sessions s
       where s.task_id = i.work_task and s.supervisor_id = i.submitted_by
         and i.captured_at between s.started_at - interval '5 minutes' and coalesce(s.stopped_at, now()) + interval '5 minutes') then
      f := f || jsonb_build_object('k', 'work');
    end if;
    if i.latitude is not null then
      select min(private.dist_m(i.latitude, i.longitude, td.latitude, td.longitude)) into d
        from public.task_transformers tt join public.transformer_details td on td.transformer_id = tt.transformer_id
       where tt.task_id = i.work_task and td.latitude is not null;
      if d > 500 then f := f || jsonb_build_object('k', 'area', 'm', round(d)); end if;
    end if;
  end if;
  return f;
end;
$$;
revoke execute on function private.review_flags(public.installations) from public, anon, authenticated;

-- Fill the checks for the records already there (before the triggers below exist).
update public.installations i set checks = private.review_flags(i);

-- 4. Before insert or update: run the checks again; a status change made outside the review function
--    (the mini form) clears the reasons and photos of an older return.
create or replace function private.installation_review_before()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status
     and new.return_reasons is not distinct from old.return_reasons
     and new.retake_photos is not distinct from old.retake_photos then
    new.return_reasons := null; new.retake_photos := null;
  end if;
  new.checks := private.review_flags(new);
  return new;
end;
$$;
revoke execute on function private.installation_review_before() from public, anon, authenticated;

-- Runs after installation_check / installation_code / installation_encroachment (triggers run by name).
create trigger installation_review_checks before insert or update on public.installations
  for each row execute function private.installation_review_before();

-- 5. The meter's history: every send, accept, return, fix and edit. Nothing is deleted.
create table public.installation_events (
  id bigint generated always as identity primary key,
  installation_id uuid not null references public.installations(id) on delete cascade,
  action text not null check (action in ('sent', 'accepted', 'returned', 'sent_again', 'reopened', 'edited')),
  by_user uuid references auth.users(id) on delete set null,
  at timestamptz not null default now(),
  note text,
  reasons text[],
  photos text[],
  changes jsonb,          -- {"new_serial": ["old", "new"], ...}
  client_id uuid unique   -- the phone's id for a fix sent again (sent twice → kept once)
);
create index installation_events_installation_idx on public.installation_events (installation_id, at);
create index installation_events_by_idx on public.installation_events (by_user);
alter table public.installation_events enable row level security;
revoke all on public.installation_events from anon, authenticated;
grant select on public.installation_events to authenticated;
-- Whoever may read the meter may read its history (the installations rules apply inside).
create policy "installation history read" on public.installation_events for select to authenticated
  using (exists (select 1 from public.installations i where i.id = installation_id));

-- The history of the records already there: when they were sent, and the last review.
insert into public.installation_events (installation_id, action, by_user, at)
  select id, 'sent', submitted_by, submitted_at from public.installations;
insert into public.installation_events (installation_id, action, by_user, at, note)
  select id, case status when 'approved' then 'accepted' else 'returned' end, reviewed_by, coalesce(reviewed_at, submitted_at), review_note
    from public.installations where status in ('approved', 'returned');

create or replace function private.installation_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o jsonb; n jsonb; ch jsonb; act text; k text;
  cl uuid := nullif(current_setting('mo.resend_client', true), '')::uuid;
begin
  if tg_op = 'INSERT' then
    insert into public.installation_events (installation_id, action, by_user, at) values (new.id, 'sent', new.submitted_by, new.submitted_at);
    return null;
  end if;
  o := to_jsonb(old); n := to_jsonb(new); ch := '{}'::jsonb;
  foreach k in array array['customer_account', 'customer_name', 'customer_id', 'area', 'feeder', 'transformer', 'meter_type',
      'old_serial', 'old_reading', 'new_serial', 'new_reading', 'technician', 'team', 'notes', 'latitude', 'longitude',
      'gps_accuracy_m', 'photo_old', 'photo_new', 'photo_final', 'photo_seal_bottom', 'photo_seal_top', 'photo_coupon'] loop
    if o -> k is distinct from n -> k then ch := ch || jsonb_build_object(k, jsonb_build_array(o -> k, n -> k)); end if;
  end loop;
  if new.status is distinct from old.status then
    act := case new.status when 'approved' then 'accepted' when 'returned' then 'returned'
             else case when cl is not null then 'sent_again' else 'reopened' end end;
  elsif ch <> '{}'::jsonb then
    act := 'edited';
  else
    return null; -- nothing worth keeping (only the checks were refreshed)
  end if;
  insert into public.installation_events (installation_id, action, by_user, note, reasons, photos, changes, client_id)
  values (new.id, act, (select auth.uid()),
          case when act in ('accepted', 'returned') then new.review_note end,
          case when act = 'returned' then new.return_reasons end,
          case when act = 'returned' then new.retake_photos end,
          nullif(ch, '{}'::jsonb),
          case when act = 'sent_again' then cl end);
  return null;
end;
$$;
revoke execute on function private.installation_log() from public, anon, authenticated;

create trigger installation_log after insert or update on public.installations
  for each row execute function private.installation_log();

-- 6. Accept, or return with a reason (office and admin).
create or replace function private.review_installation(p_id uuid, p_accept boolean, p_reasons text[], p_note text, p_photos text[])
returns json language plpgsql security definer set search_path = '' as $$
declare
  r public.installations;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  rs text[] := (select array_agg(distinct x order by x) from unnest(coalesce(p_reasons, '{}')) x);
  ps text[] := (select array_agg(distinct x order by x) from unnest(coalesce(p_photos, '{}')) x);
begin
  if not private.has_role('office', 'admin') then raise exception 'Only the office reviews meters.'; end if;
  select * into r from public.installations where id = p_id for update;
  if not found then raise exception 'This meter was not found.'; end if;
  if length(note) > 500 then raise exception 'The note is too long.'; end if;
  if p_accept then
    if r.status = 'approved' then raise exception 'Already accepted.'; end if;
    update public.installations set status = 'approved', review_note = note, reviewed_by = (select auth.uid()), reviewed_at = now(),
           return_reasons = null, retake_photos = null
     where id = p_id;
  else
    if r.status = 'returned' then raise exception 'Already returned.'; end if;
    if rs is null then raise exception 'Choose a reason.'; end if;
    if not rs <@ array['photo','serial','customer','reading','far','other'] then raise exception 'Unknown reason.'; end if;
    if 'other' = any(rs) and note is null then raise exception 'Write the reason.'; end if;
    if ps is not null and not ps <@ array['old','new','final','seal_bottom','seal_top','coupon'] then raise exception 'Unknown photo.'; end if;
    update public.installations set status = 'returned', review_note = note, reviewed_by = (select auth.uid()), reviewed_at = now(),
           return_reasons = rs, retake_photos = ps
     where id = p_id;
  end if;
  return json_build_object('status', case when p_accept then 'approved' else 'returned' end);
end;
$$;
revoke execute on function private.review_installation(uuid, boolean, text[], text, text[]) from public, anon;
grant execute on function private.review_installation(uuid, boolean, text[], text, text[]) to authenticated;

create or replace function public.review_installation(p_id uuid, p_accept boolean, p_reasons text[] default null, p_note text default null, p_photos text[] default null)
returns json language sql security invoker set search_path = '' as $$ select private.review_installation(p_id, p_accept, p_reasons, p_note, p_photos) $$;
revoke execute on function public.review_installation(uuid, boolean, text[], text, text[]) from public, anon;
grant execute on function public.review_installation(uuid, boolean, text[], text, text[]) to authenticated;

-- 7. The supervisor fixes a returned meter and sends it again.
--    p_fields: any of new_serial, new_reading, old_serial, old_reading, technician, meter_type, notes,
--              customer_id, latitude + longitude + gps_accuracy_m (together).
--    p_photos: {"seal_top": "<uid>/<client>/seal_top.jpg", ...} new photos already uploaded (never an overwrite).
--    p_client: the phone's id; the same fix sent twice is kept once.
create or replace function private.resend_installation(p_id uuid, p_client uuid, p_fields jsonb, p_photos jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare
  r public.installations;
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  ph jsonb := coalesce(p_photos, '{}'::jsonb);
  me uuid := (select auth.uid());
  k text; v text;
  digits constant text := '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
  latin constant text := '01234567890123456789';
  c public.customers;
begin
  if p_client is null then raise exception 'Missing id.'; end if;
  if exists (select 1 from public.installation_events e where e.client_id = p_client) then
    return json_build_object('status', 'pending', 'again', true); -- already arrived
  end if;
  if not private.has_role('supervisor', 'admin') then raise exception 'Only the supervisor fixes a returned meter.'; end if;
  select * into r from public.installations where id = p_id for update;
  if not found or r.submitted_by is distinct from me then raise exception 'This meter is not yours.'; end if;
  if r.status <> 'returned' then raise exception 'This meter is not returned.'; end if;

  for k in select jsonb_object_keys(f) loop
    if k not in ('new_serial', 'new_reading', 'old_serial', 'old_reading', 'technician', 'meter_type', 'notes',
                 'customer_id', 'latitude', 'longitude', 'gps_accuracy_m') then
      raise exception 'This field cannot be changed: %', k;
    end if;
  end loop;
  for k in select jsonb_object_keys(ph) loop
    if k not in ('old', 'new', 'final', 'seal_bottom', 'seal_top', 'coupon') then raise exception 'Unknown photo.'; end if;
    v := ph ->> k;
    if v is null or split_part(v, '/', 1) <> me::text then raise exception 'A photo is not in your folder.'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'installation-photos' and o.name = v) then
      raise exception 'A photo did not arrive. Send again.';
    end if;
  end loop;

  if f ? 'new_serial' then r.new_serial := translate(btrim(f ->> 'new_serial'), digits, latin); end if;
  if f ? 'old_serial' then r.old_serial := nullif(translate(btrim(coalesce(f ->> 'old_serial', '')), digits, latin), ''); end if;
  if f ? 'new_reading' then r.new_reading := (translate(f ->> 'new_reading', digits, latin))::numeric; end if;
  if f ? 'old_reading' then r.old_reading := (translate(f ->> 'old_reading', digits, latin))::numeric; end if;
  if f ? 'technician' then r.technician := btrim(f ->> 'technician'); end if;
  if f ? 'meter_type' then r.meter_type := f ->> 'meter_type'; end if;
  if f ? 'notes' then r.notes := nullif(btrim(coalesce(f ->> 'notes', '')), ''); end if;
  if f ? 'latitude' or f ? 'longitude' or f ? 'gps_accuracy_m' then
    if not (f ? 'latitude' and f ? 'longitude') then raise exception 'Send the whole location.'; end if;
    r.latitude := (f ->> 'latitude')::float8; r.longitude := (f ->> 'longitude')::float8;
    r.gps_accuracy_m := (f ->> 'gps_accuracy_m')::numeric;
  end if;
  if f ? 'customer_id' then
    select * into c from public.customers where id = (f ->> 'customer_id')::bigint;
    if not found then raise exception 'This customer was not found.'; end if;
    r.customer_id := c.id; r.customer_name := c.name; r.customer_account := coalesce(c.account_no, '');
  end if;
  if ph ? 'old' then r.photo_old := ph ->> 'old'; end if;
  if ph ? 'new' then r.photo_new := ph ->> 'new'; end if;
  if ph ? 'final' then r.photo_final := ph ->> 'final'; end if;
  if ph ? 'seal_bottom' then r.photo_seal_bottom := ph ->> 'seal_bottom'; end if;
  if ph ? 'seal_top' then r.photo_seal_top := ph ->> 'seal_top'; end if;
  if ph ? 'coupon' then r.photo_coupon := ph ->> 'coupon'; end if;

  -- The same rules as at saving.
  if coalesce(r.new_serial, '') !~ '^[0-9]{5,20}$' then raise exception 'The new meter number must be digits only.'; end if;
  if r.old_serial is not null and r.old_serial !~ '^[0-9]{1,20}$' then raise exception 'The old meter number must be digits only.'; end if;
  if coalesce(btrim(r.technician), '') = '' and r.source = 'app' then raise exception 'Type the technician name.'; end if;
  if r.new_reading < 0 or r.old_reading < 0 then raise exception 'A reading cannot be negative.'; end if;
  if exists (select 1 from public.installations o where o.id <> r.id and lower(btrim(o.new_serial)) = lower(btrim(r.new_serial))) then
    raise exception 'This meter number belongs to another meter: %',
      (select o.task_id from public.installations o where o.id <> r.id and lower(btrim(o.new_serial)) = lower(btrim(r.new_serial)) limit 1);
  end if;
  if r.work_task is not null and (r.photo_new is null or r.photo_final is null or r.photo_seal_top is null
     or r.photo_seal_bottom is null or r.photo_coupon is null or (r.old_serial is not null and r.photo_old is null)) then
    raise exception 'A required photo is missing.';
  end if;

  perform set_config('mo.resend_client', p_client::text, true);
  update public.installations set
    new_serial = r.new_serial, old_serial = r.old_serial, new_reading = r.new_reading, old_reading = r.old_reading,
    technician = r.technician, meter_type = r.meter_type, notes = r.notes,
    latitude = r.latitude, longitude = r.longitude, gps_accuracy_m = r.gps_accuracy_m,
    customer_id = r.customer_id, customer_name = r.customer_name, customer_account = r.customer_account,
    photo_old = r.photo_old, photo_new = r.photo_new, photo_final = r.photo_final,
    photo_seal_bottom = r.photo_seal_bottom, photo_seal_top = r.photo_seal_top, photo_coupon = r.photo_coupon,
    status = 'pending', review_note = null, reviewed_by = null, reviewed_at = null,
    return_reasons = null, retake_photos = null, resent_at = now()
  where id = p_id;
  perform set_config('mo.resend_client', '', true);
  return json_build_object('status', 'pending', 'again', false);
end;
$$;
revoke execute on function private.resend_installation(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function private.resend_installation(uuid, uuid, jsonb, jsonb) to authenticated;

create or replace function public.resend_installation(p_id uuid, p_client uuid, p_fields jsonb default '{}', p_photos jsonb default '{}')
returns json language sql security invoker set search_path = '' as $$ select private.resend_installation(p_id, p_client, p_fields, p_photos) $$;
revoke execute on function public.resend_installation(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.resend_installation(uuid, uuid, jsonb, jsonb) to authenticated;

-- 8. The supervisor reads the new photos of a fix (own folder, already allowed) and the office reads all (already allowed).
--    Lists for the review page: waiting oldest first.
create index installations_status_idx on public.installations (status, submitted_at);
