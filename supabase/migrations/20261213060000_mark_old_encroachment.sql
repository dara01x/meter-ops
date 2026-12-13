-- Client's request (2026-12-13): records sent before the encroachment feature existed can be turned into encroachment
-- records by the office reviewer (Omed) or the admin. He types the customer's name and phone, picks the plan, chooses the
-- first due date, and says whether the first instalment was already taken (date and receipt). The instalments are then made
-- like for a new record, so the house appears in the Payments tab. Additive: one new function pair; the supervisors' form,
-- the insert triggers and every existing record stay as they are. A record that is already an encroachment record is refused.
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
  -- The same checks as the form (private.installation_encroachment).
  p_name := btrim(coalesce(p_name, ''));
  if p_name = '' then raise exception 'Type the customer''s name.'; end if;
  if length(p_name) > 200 then raise exception 'The customer''s name is too long.'; end if;
  p := regexp_replace(translate(coalesce(p_phone, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[\s\-()]', '', 'g');
  p := regexp_replace(p, '^(\+|00)?964', '0');
  if p !~ '^07[0-9]{9}$' then raise exception 'The customer''s phone must be 11 digits starting with 07.'; end if;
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
revoke execute on function private.mark_encroachment(uuid, text, text, integer, date, boolean, date, text) from public, anon;
grant execute on function private.mark_encroachment(uuid, text, text, integer, date, boolean, date, text) to authenticated;

create or replace function public.mark_encroachment(p_id uuid, p_name text, p_phone text, p_plan integer, p_start date,
  p_first_paid boolean default false, p_paid_on date default null, p_receipt text default null)
returns void language sql set search_path = '' as $$
  select private.mark_encroachment(p_id, p_name, p_phone, p_plan, p_start, p_first_paid, p_paid_on, p_receipt)
$$;
revoke execute on function public.mark_encroachment(uuid, text, text, integer, date, boolean, date, text) from public, anon;
grant execute on function public.mark_encroachment(uuid, text, text, integer, date, boolean, date, text) to authenticated;
