-- Client edit 2026-12-21 (Dara): "the payment role should be added to the manager role … the manager should have all of the
-- capabilities of the payment role". The manager reads encroachment payments and their log, and records / cancels payments
-- and sets the customer's phone, like the payments officer. Additive: two read rules; three functions gain 'manager'
-- (bodies otherwise unchanged). The mini form's payments screens keep working exactly as before.

create policy "payments read by manager" on public.encroachment_payments
  for select to authenticated using ((select private.has_role('manager')));
create policy "payment log read by manager" on public.encroachment_payment_log
  for select to authenticated using ((select private.has_role('manager')));

create or replace function private.record_encroachment_payment(p_payment uuid, p_paid_on date, p_receipt text, p_note text)
returns void language plpgsql security definer set search_path = '' as $function$
declare r public.encroachment_payments; today date := (now() at time zone 'Asia/Baghdad')::date; first_day date;
begin
  if not private.has_role('payments', 'admin', 'manager') then raise exception 'Not allowed.'; end if;
  select * into r from public.encroachment_payments where id = p_payment for update;
  if not found then raise exception 'Payment not found.'; end if;
  if r.paid_on is not null then raise exception 'This instalment is already paid.'; end if;
  if exists (select 1 from public.encroachment_payments x where x.installation_id = r.installation_id and x.n < r.n and x.paid_on is null) then
    raise exception 'Record the earlier instalment first.';
  end if;
  select (i.submitted_at at time zone 'Asia/Baghdad')::date into first_day from public.installations i where i.id = r.installation_id;
  if p_paid_on is null or p_paid_on > today or p_paid_on < first_day then
    raise exception 'Choose a date between the installation and today.';
  end if;
  p_receipt := nullif(btrim(translate(coalesce(p_receipt, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789')), '');
  p_note := nullif(btrim(coalesce(p_note, '')), '');
  if length(p_receipt) > 40 or length(p_note) > 500 then raise exception 'The receipt number or note is too long.'; end if;
  update public.encroachment_payments set paid_on = p_paid_on, receipt_no = p_receipt, note = p_note,
    recorded_by = (select auth.uid()), recorded_at = now() where id = r.id;
  insert into public.encroachment_payment_log (payment_id, action, amount, paid_on, receipt_no, note, by_user)
  values (r.id, 'paid', r.amount, p_paid_on, p_receipt, p_note, (select auth.uid()));
end;
$function$;

create or replace function private.cancel_encroachment_payment(p_payment uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $function$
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
  update public.encroachment_payments set paid_on = null, receipt_no = null, note = null, recorded_by = null, recorded_at = null where id = r.id;
  insert into public.encroachment_payment_log (payment_id, action, amount, paid_on, receipt_no, note, by_user)
  values (r.id, 'cancelled', r.amount, r.paid_on, r.receipt_no, p_reason, (select auth.uid()));
end;
$function$;

create or replace function private.set_encroachment_phone(p_id uuid, p_phone text)
returns text language plpgsql security definer set search_path = '' as $function$
declare r public.installations; p text;
begin
  if not private.has_role('office', 'payments', 'admin', 'manager') then raise exception 'Not allowed.'; end if;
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
$function$;
