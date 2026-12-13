-- Client's request (2026-12-13): the customer's phone is no longer required on an encroachment record; it can be added later
-- by the office reviewer or the payments officer. When a phone is given it must still be 11 digits starting with 07.
-- Loosens two checks (the form's insert trigger and mark_encroachment) and adds set_encroachment_phone. Nothing is dropped.

-- 1. The form's check: name and plan still required; phone optional but checked when given.
create or replace function private.installation_encroachment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_encroachment then
    new.customer_phone := null; new.payment_plan := null; new.first_receipt_no := null;
    return new;
  end if;
  if coalesce(btrim(new.customer_name), '') = '' then
    raise exception 'Type the customer''s name.';
  end if;
  new.customer_phone := private.clean_phone(new.customer_phone);
  if new.payment_plan is null or not exists (select 1 from public.encroachment_plans x where x.instalments = new.payment_plan) then
    raise exception 'Choose how the customer pays.';
  end if;
  new.first_receipt_no := nullif(btrim(regexp_replace(translate(coalesce(new.first_receipt_no, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\s+', ' ', 'g')), '');
  if length(new.first_receipt_no) > 40 then
    raise exception 'The receipt number is too long.';
  end if;
  return new;
end;
$$;

-- 2. A phone as typed → 07XXXXXXXXX, or null when empty. Arabic digits read, spaces and dashes dropped, +964 written as 0.
create or replace function private.clean_phone(p text)
returns text language plpgsql immutable set search_path = '' as $$
begin
  p := regexp_replace(translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[\s\-()]', '', 'g');
  if p = '' then return null; end if;
  p := regexp_replace(p, '^(\+|00)?964', '0');
  if p !~ '^07[0-9]{9}$' then raise exception 'The customer''s phone must be 11 digits starting with 07.'; end if;
  return p;
end;
$$;
revoke execute on function private.clean_phone(text) from public, anon, authenticated;

-- 3. Older records made encroachment records: the phone may be left empty too.
create or replace function private.mark_encroachment(p_id uuid, p_name text, p_phone text, p_plan integer, p_start date,
  p_first_paid boolean, p_paid_on date, p_receipt text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.installations; amt integer; pay uuid; p text;
  today date := (now() at time zone 'Asia/Baghdad')::date; day0 date;
begin
  if not private.has_role('office', 'admin') then raise exception 'Not allowed.'; end if;
  select * into r from public.installations where id = p_id for update;
  if not found then raise exception 'Record not found.'; end if;
  if r.is_encroachment or exists (select 1 from public.encroachment_payments x where x.installation_id = p_id) then
    raise exception 'This record is already an encroachment record.';
  end if;
  day0 := (r.submitted_at at time zone 'Asia/Baghdad')::date;
  p_name := btrim(coalesce(p_name, ''));
  if p_name = '' then raise exception 'Type the customer''s name.'; end if;
  if length(p_name) > 200 then raise exception 'The customer''s name is too long.'; end if;
  p := private.clean_phone(p_phone);
  select amount_each into amt from public.encroachment_plans where instalments = p_plan;
  if amt is null then raise exception 'Choose how the customer pays.'; end if;
  if p_start is null or p_start < day0 or p_start > today + 62 then
    raise exception 'Choose a first due date between the installation and two months from today.';
  end if;
  p_first_paid := coalesce(p_first_paid, false);
  p_receipt := case when p_first_paid then nullif(btrim(regexp_replace(translate(coalesce(p_receipt, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\s+', ' ', 'g')), '') end;
  if length(p_receipt) > 40 then raise exception 'The receipt number is too long.'; end if;
  if p_first_paid and (p_paid_on is null or p_paid_on < day0 or p_paid_on > today) then
    raise exception 'Choose a payment date between the installation and today.';
  end if;

  update public.installations set is_encroachment = true, customer_name = p_name, customer_phone = p,
    payment_plan = p_plan, first_receipt_no = p_receipt
  where id = p_id;
  for k in 1 .. p_plan loop
    insert into public.encroachment_payments (installation_id, n, of_n, amount, due_date, paid_on, receipt_no, note, recorded_by, recorded_at)
    values (p_id, k, p_plan, amt, (p_start + make_interval(months => k - 1))::date,
      case when k = 1 and p_first_paid then p_paid_on end, case when k = 1 and p_first_paid then p_receipt end, null,
      case when k = 1 and p_first_paid then (select auth.uid()) end, case when k = 1 and p_first_paid then now() end)
    returning id into pay;
    if k = 1 and p_first_paid then
      insert into public.encroachment_payment_log (payment_id, action, amount, paid_on, receipt_no, note, by_user)
      values (pay, 'paid', amt, p_paid_on, p_receipt, 'Added later by the reviewer', (select auth.uid()));
    end if;
  end loop;
end;
$$;

-- 4. Add, change or clear the phone of an encroachment record later (office, payments, admin). Kept in the record's history.
create or replace function private.set_encroachment_phone(p_id uuid, p_phone text)
returns text language plpgsql security definer set search_path = '' as $$
declare r public.installations; p text;
begin
  if not private.has_role('office', 'payments', 'admin') then raise exception 'Not allowed.'; end if;
  select * into r from public.installations where id = p_id for update;
  if not found or not r.is_encroachment then raise exception 'Record not found.'; end if;
  p := private.clean_phone(p_phone);
  if p is distinct from r.customer_phone then
    update public.installations set customer_phone = p where id = p_id;
    insert into public.installation_events (installation_id, action, by_user, changes)
    values (p_id, 'edited', (select auth.uid()), jsonb_build_object('customer_phone', jsonb_build_array(r.customer_phone, p)));
  end if;
  return p;
end;
$$;
revoke execute on function private.set_encroachment_phone(uuid, text) from public, anon;
grant execute on function private.set_encroachment_phone(uuid, text) to authenticated;

create or replace function public.set_encroachment_phone(p_id uuid, p_phone text)
returns text language sql set search_path = '' as $$ select private.set_encroachment_phone(p_id, p_phone) $$;
revoke execute on function public.set_encroachment_phone(uuid, text) from public, anon;
grant execute on function public.set_encroachment_phone(uuid, text) to authenticated;
