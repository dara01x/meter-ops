-- Client's request (2026-12-11, design approved by Dara): encroachment (تجاوز) customers pay for their meter,
-- in full or in 2 or 3 instalments. The supervisor takes the first payment at installation; one employee
-- (new role 'payments') records the rest. These records are not for the office review.
-- Additive only: one more allowed role, new nullable columns on installations, new tables, functions and policies.

-- 1) The new role
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('supervisor', 'office', 'admin', 'planner', 'control', 'engineer', 'manager', 'viewer', 'payments'));

-- 2) The plans and their amount per instalment (the admin changes them on the Lists page)
create table public.encroachment_plans (
  instalments smallint primary key check (instalments between 1 and 3),
  amount_each integer not null check (amount_each between 1000 and 100000000),
  updated_at timestamptz not null default now()
);
insert into public.encroachment_plans (instalments, amount_each) values (1, 462500), (2, 231250), (3, 154000);
alter table public.encroachment_plans enable row level security;
revoke all on public.encroachment_plans from anon, authenticated;
grant select on public.encroachment_plans to authenticated;
grant update (amount_each) on public.encroachment_plans to authenticated;
create policy "plans read" on public.encroachment_plans for select to authenticated using (true);
create policy "plans edited by admin" on public.encroachment_plans for update to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- 3) On the installation: encroachment or not, the customer's phone, the plan, the first payment's receipt
alter table public.installations
  add column is_encroachment boolean not null default false,
  add column customer_phone text,
  add column payment_plan smallint check (payment_plan between 1 and 3),
  add column first_receipt_no text;
create index installations_encroachment_idx on public.installations (is_encroachment) where is_encroachment;

-- 4) One row per instalment; the current state. Changed only by the functions below.
create table public.encroachment_payments (
  id uuid primary key default gen_random_uuid(),
  installation_id uuid not null references public.installations(id) on delete cascade,
  n smallint not null check (n between 1 and 3),
  of_n smallint not null check (of_n between 1 and 3 and n <= of_n),
  amount integer not null check (amount > 0),
  due_date date not null,
  paid_on date,
  receipt_no text check (length(receipt_no) <= 40),
  note text check (length(note) <= 500),
  recorded_by uuid references auth.users(id),
  recorded_at timestamptz,
  unique (installation_id, n)
);
create index encroachment_payments_due_idx on public.encroachment_payments (due_date) where paid_on is null;

-- Every payment recorded or cancelled, kept for ever.
create table public.encroachment_payment_log (
  id bigint generated always as identity primary key,
  payment_id uuid not null references public.encroachment_payments(id) on delete cascade,
  action text not null check (action in ('paid', 'cancelled')),
  amount integer not null,
  paid_on date,
  receipt_no text,
  note text,
  by_user uuid references auth.users(id),
  at timestamptz not null default now()
);
create index encroachment_payment_log_payment_idx on public.encroachment_payment_log (payment_id);

alter table public.encroachment_payments enable row level security;
alter table public.encroachment_payment_log enable row level security;
revoke all on public.encroachment_payments, public.encroachment_payment_log from anon, authenticated;
grant select on public.encroachment_payments, public.encroachment_payment_log to authenticated;
create policy "payments read by staff or the supervisor" on public.encroachment_payments for select to authenticated
  using ((select private.has_role('payments', 'admin'))
    or exists (select 1 from public.installations i where i.id = installation_id and i.submitted_by = (select auth.uid())));
create policy "payment log read by staff" on public.encroachment_payment_log for select to authenticated
  using ((select private.has_role('payments', 'admin')));

-- 5) The payments officer reads encroachment installations, their photos and people's names.
create policy "installations read by payments" on public.installations for select to authenticated
  using (is_encroachment and (select private.has_role('payments')));
create policy "payments reads profiles" on public.profiles for select to authenticated
  using ((select private.has_role('payments')));
create policy "photos read by payments" on storage.objects for select to authenticated
  using (bucket_id = 'installation-photos' and (select private.has_role('payments'))
    and exists (select 1 from public.installations i where i.is_encroachment
      and name in (i.photo_new, i.photo_old, i.photo_final, i.photo_seal_top, i.photo_seal_bottom, i.photo_coupon)));

-- 6) Checks on a new installation. Runs after installation_check and before installation_code (names sort).
create function private.installation_encroachment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare p text;
begin
  if not new.is_encroachment then
    new.customer_phone := null; new.payment_plan := null; new.first_receipt_no := null;
    return new;
  end if;
  if coalesce(btrim(new.customer_name), '') = '' then
    raise exception 'Type the customer''s name.';
  end if;
  -- The phone: Arabic digits read, spaces and dashes dropped, +964 written as 0.
  p := regexp_replace(translate(coalesce(new.customer_phone, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[\s\-()]', '', 'g');
  p := regexp_replace(p, '^(\+|00)?964', '0');
  if p !~ '^07[0-9]{9}$' then
    raise exception 'The customer''s phone must be 11 digits starting with 07.';
  end if;
  new.customer_phone := p;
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
revoke execute on function private.installation_encroachment() from public, anon, authenticated;
create trigger installation_encroachment before insert on public.installations
  for each row execute function private.installation_encroachment();

-- After the installation is saved: its instalments, the first one received by the supervisor.
create function private.encroachment_schedule()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  amt integer; day0 date; pay uuid;
begin
  if not new.is_encroachment then return null; end if;
  select amount_each into amt from public.encroachment_plans where instalments = new.payment_plan;
  day0 := (new.submitted_at at time zone 'Asia/Baghdad')::date;
  for k in 1 .. new.payment_plan loop
    insert into public.encroachment_payments (installation_id, n, of_n, amount, due_date, paid_on, receipt_no, note, recorded_by, recorded_at)
    values (new.id, k, new.payment_plan, amt, (day0 + make_interval(months => k - 1))::date,
      case when k = 1 then day0 end, case when k = 1 then new.first_receipt_no end, null,
      case when k = 1 then new.submitted_by end, case when k = 1 then new.submitted_at end)
    returning id into pay;
    if k = 1 then
      insert into public.encroachment_payment_log (payment_id, action, amount, paid_on, receipt_no, note, by_user)
      values (pay, 'paid', amt, day0, new.first_receipt_no, 'At installation', new.submitted_by);
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function private.encroachment_schedule() from public, anon, authenticated;
create trigger encroachment_schedule after insert on public.installations
  for each row execute function private.encroachment_schedule();

-- 7) Recording and cancelling a payment (payments officer or admin)
create function private.record_encroachment_payment(p_payment uuid, p_paid_on date, p_receipt text, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare r public.encroachment_payments; today date := (now() at time zone 'Asia/Baghdad')::date; first_day date;
begin
  if not private.has_role('payments', 'admin') then raise exception 'Not allowed.'; end if;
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
$$;

create function private.cancel_encroachment_payment(p_payment uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare r public.encroachment_payments;
begin
  if not private.has_role('payments', 'admin') then raise exception 'Not allowed.'; end if;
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
$$;

revoke execute on function private.record_encroachment_payment(uuid, date, text, text), private.cancel_encroachment_payment(uuid, text) from public, anon;
grant execute on function private.record_encroachment_payment(uuid, date, text, text), private.cancel_encroachment_payment(uuid, text) to authenticated;
create function public.record_encroachment_payment(p_payment uuid, p_paid_on date, p_receipt text default null, p_note text default null) returns void
  language sql security invoker set search_path = '' as $$ select private.record_encroachment_payment(p_payment, p_paid_on, p_receipt, p_note) $$;
create function public.cancel_encroachment_payment(p_payment uuid, p_reason text) returns void
  language sql security invoker set search_path = '' as $$ select private.cancel_encroachment_payment(p_payment, p_reason) $$;
revoke execute on function public.record_encroachment_payment(uuid, date, text, text), public.cancel_encroachment_payment(uuid, text) from public, anon;
grant execute on function public.record_encroachment_payment(uuid, date, text, text), public.cancel_encroachment_payment(uuid, text) to authenticated;

-- 8) One row per encroachment customer, worked out on the server (each reader sees what their policies allow).
create view public.encroachment_accounts with (security_invoker = on) as
select i.id, i.task_id, i.customer_name, i.customer_phone, i.new_serial, i.team, i.technician, i.payment_plan,
  i.submitted_by, i.submitted_at, (i.submitted_at at time zone 'Asia/Baghdad')::date as installed_on,
  coalesce(sum(p.amount) filter (where p.paid_on is not null), 0)::integer as paid,
  coalesce(sum(p.amount) filter (where p.paid_on is null), 0)::integer as left_to_pay,
  min(p.due_date) filter (where p.paid_on is null) as next_due,
  (min(p.n) filter (where p.paid_on is null))::smallint as next_n,
  greatest(0, (now() at time zone 'Asia/Baghdad')::date - min(p.due_date) filter (where p.paid_on is null)) as days_overdue,
  case when count(*) filter (where p.paid_on is null) = 0 then 'paid'
       when min(p.due_date) filter (where p.paid_on is null) < (now() at time zone 'Asia/Baghdad')::date then 'late'
       else 'owe' end as pay_status
from public.installations i
join public.encroachment_payments p on p.installation_id = i.id
where i.is_encroachment
group by i.id;
revoke all on public.encroachment_accounts from anon, authenticated;
grant select on public.encroachment_accounts to authenticated;
