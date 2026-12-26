-- Where an encroachment payment was paid: at the customer's home or at the company (client, 2026-12-26).
-- Only adds things. Payments already recorded keep an empty place, and a form that does not send
-- the place yet (a phone still on the old page) works exactly as before.

-- 1) The place, on the form's record, on each payment and in the history
alter table public.installations add column first_paid_place text
  constraint installations_first_paid_place_check check (first_paid_place in ('home', 'company'));
alter table public.encroachment_payments add column paid_place text
  constraint encroachment_payments_paid_place_check check (paid_place in ('home', 'company'));
alter table public.encroachment_payment_log add column paid_place text
  constraint encroachment_payment_log_paid_place_check check (paid_place in ('home', 'company'));
comment on column public.installations.first_paid_place is 'Encroachment: where the first payment was paid (home, company); empty = not asked.';
comment on column public.encroachment_payments.paid_place is 'Where it was paid (home, company); empty = not paid, or recorded before 2026-12-26.';
grant select (first_paid_place), insert (first_paid_place) on public.installations to authenticated;
grant select (paid_place) on public.encroachment_payments, public.encroachment_payment_log to authenticated;

-- 2) A record that is not an encroachment never keeps a place (the other lines are unchanged)
create or replace function private.installation_encroachment()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not new.is_encroachment then
    new.customer_phone := null; new.payment_plan := null; new.first_receipt_no := null; new.first_paid_place := null;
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

-- 3) The schedule carries the place of the first payment
create or replace function private.encroachment_schedule()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  amt integer; day0 date; pay uuid;
begin
  if not new.is_encroachment then return null; end if;
  select amount_each into amt from public.encroachment_plans where instalments = new.payment_plan;
  day0 := (new.submitted_at at time zone 'Asia/Baghdad')::date;
  for k in 1 .. new.payment_plan loop
    insert into public.encroachment_payments (installation_id, n, of_n, amount, due_date, paid_on, receipt_no, note, recorded_by, recorded_at, paid_place)
    values (new.id, k, new.payment_plan, amt, (day0 + make_interval(months => k - 1))::date,
      case when k = 1 then day0 end, case when k = 1 then new.first_receipt_no end, null,
      case when k = 1 then new.submitted_by end, case when k = 1 then new.submitted_at end,
      case when k = 1 then new.first_paid_place end)
    returning id into pay;
    if k = 1 then
      insert into public.encroachment_payment_log (payment_id, action, amount, paid_on, receipt_no, note, by_user, paid_place)
      values (pay, 'paid', amt, day0, new.first_receipt_no, 'At installation', new.submitted_by, new.first_paid_place);
    end if;
  end loop;
  return null;
end;
$$;

-- 4) Recording a payment with its place: a second form of the same function. The one without the place stays.
create function private.record_encroachment_payment(p_payment uuid, p_paid_on date, p_receipt text, p_note text, p_place text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not private.has_role('payments', 'admin', 'manager') then raise exception 'Not allowed.'; end if;
  if p_place is null or p_place not in ('home', 'company') then
    raise exception 'Choose where it was paid.';
  end if;
  perform private.record_encroachment_payment(p_payment, p_paid_on, p_receipt, p_note); -- all its checks; locks the payment
  update public.encroachment_payments set paid_place = p_place where id = p_payment;
  update public.encroachment_payment_log set paid_place = p_place
    where id = (select max(l.id) from public.encroachment_payment_log l where l.payment_id = p_payment and l.action = 'paid');
end;
$$;
create function public.record_encroachment_payment(p_payment uuid, p_paid_on date, p_receipt text, p_note text, p_place text)
returns void language sql set search_path = ''
as $$ select private.record_encroachment_payment(p_payment, p_paid_on, p_receipt, p_note, p_place) $$;
revoke execute on function private.record_encroachment_payment(uuid, date, text, text, text) from public, anon;
revoke execute on function public.record_encroachment_payment(uuid, date, text, text, text) from public, anon;
grant execute on function private.record_encroachment_payment(uuid, date, text, text, text) to authenticated;
grant execute on function public.record_encroachment_payment(uuid, date, text, text, text) to authenticated;

-- 5) A cancelled payment loses its place; the history keeps it (the other lines are unchanged)
create or replace function private.cancel_encroachment_payment(p_payment uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare r public.encroachment_payments;
begin
  if not private.has_role('payments', 'admin', 'manager') then raise exception 'Not allowed.'; end if;
  p_reason := nullif(btrim(coalesce(p_reason, '')), '');
  if p_reason is null then raise exception 'Write why the payment is cancelled.'; end if;
  if length(p_reason) > 500 then raise exception 'The reason is too long.'; end if;
  select * into r from public.encroachment_payments where id = p_payment for update;
  if not found then raise exception 'Payment not found.'; end if;
  if r.paid_on is null then raise exception 'This instalment is not paid.'; end if;
  if exists (select 1 from public.encroachment_payments x where x.installation_id = r.installation_id and x.n > r.n and x.paid_on is not null) then
    raise exception 'Cancel the later instalment first.';
  end if;
  update public.encroachment_payments set paid_on = null, receipt_no = null, note = null, recorded_by = null, recorded_at = null, paid_place = null where id = r.id;
  insert into public.encroachment_payment_log (payment_id, action, amount, paid_on, receipt_no, note, by_user, paid_place)
  values (r.id, 'cancelled', r.amount, r.paid_on, r.receipt_no, p_reason, (select auth.uid()), r.paid_place);
end;
$$;
