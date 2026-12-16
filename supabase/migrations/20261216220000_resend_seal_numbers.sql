-- Phase 31 (2026-12-16): a supervisor fixing a returned meter in the full app may also correct the two seal numbers.
-- Same function as in 20261211200000_office_review, with seal_top_no / seal_bottom_no allowed. The mini form does not use it.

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
                 'customer_id', 'latitude', 'longitude', 'gps_accuracy_m', 'seal_top_no', 'seal_bottom_no') then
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
  -- Seal numbers (2026-12-16, phase 31): typed again by the supervisor; a typed number is no longer "read from the photo".
  if f ? 'seal_top_no' then r.seal_top_no := nullif(translate(btrim(coalesce(f ->> 'seal_top_no', '')), digits, latin), ''); r.seal_from_photo := false; end if;
  if f ? 'seal_bottom_no' then r.seal_bottom_no := nullif(translate(btrim(coalesce(f ->> 'seal_bottom_no', '')), digits, latin), ''); r.seal_from_photo := false; end if;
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
    seal_top_no = r.seal_top_no, seal_bottom_no = r.seal_bottom_no, seal_from_photo = r.seal_from_photo,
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
