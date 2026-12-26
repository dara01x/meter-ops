-- Client edit 2026-12-26 (design approved by Dara): delete a customer from Payments with a note.
-- "some of them we entered twice so we want to have the delete option and when we delete we want … notes saying why".
-- The customer leaves the Payments list, its totals and its Excel, in both apps. Nothing is erased: the meter, its photos,
-- its HEXING file, the instalments and their log stay. A Deleted list keeps the note, who and when, and can bring it back.
-- For the payments officer, the manager and the admin (the roles that already work in Payments).
-- Mini form: its Payments list reads encroachment_accounts (same columns), so deleted customers leave it by themselves.

-- 1) One row per delete; bringing it back closes the row, so the history stays.
create table public.encroachment_removals (
  id uuid primary key default gen_random_uuid(),
  installation_id uuid not null references public.installations(id) on delete cascade,
  reason text not null check (length(reason) between 3 and 500),
  removed_by uuid references auth.users(id),
  removed_at timestamptz not null default now(),
  restored_by uuid references auth.users(id),
  restored_at timestamptz
);
create unique index encroachment_removals_active_idx on public.encroachment_removals (installation_id) where restored_at is null;
create index encroachment_removals_installation_idx on public.encroachment_removals (installation_id);
create index encroachment_removals_removed_by_idx on public.encroachment_removals (removed_by);
create index encroachment_removals_restored_by_idx on public.encroachment_removals (restored_by);
alter table public.encroachment_removals enable row level security;
revoke all on public.encroachment_removals from anon, authenticated;
grant select on public.encroachment_removals to authenticated;
create policy "removals read by payments staff" on public.encroachment_removals for select to authenticated
  using ((select private.has_role('payments', 'admin', 'manager')));

-- 2) The Payments list leaves deleted customers out. Same columns, same order.
create or replace view public.encroachment_accounts with (security_invoker = on) as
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
  and not exists (select 1 from public.encroachment_removals x where x.installation_id = i.id and x.restored_at is null)
group by i.id;

-- 3) No payment is recorded or cancelled on a deleted customer (an old page left open).
create function private.encroachment_payment_not_removed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.encroachment_removals x where x.installation_id = new.installation_id and x.restored_at is null) then
    raise exception 'This customer is deleted from payments.';
  end if;
  return new;
end;
$$;
revoke execute on function private.encroachment_payment_not_removed() from public, anon, authenticated;
create trigger encroachment_payment_not_removed before update on public.encroachment_payments
  for each row execute function private.encroachment_payment_not_removed();

-- 4) Delete with a note, and bring back.
create function private.remove_encroachment(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('payments', 'admin', 'manager') then raise exception 'Not allowed.'; end if;
  p_reason := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  if length(p_reason) < 3 then raise exception 'Write why this customer is deleted.'; end if;
  if length(p_reason) > 500 then raise exception 'The reason is too long.'; end if;
  -- Locks the instalments, so a payment being recorded at the same moment waits for this.
  perform 1 from public.encroachment_payments x where x.installation_id = p_id for update;
  if not found then raise exception 'Customer not found.'; end if;
  if exists (select 1 from public.encroachment_removals x where x.installation_id = p_id and x.restored_at is null) then
    raise exception 'This customer is already deleted.';
  end if;
  insert into public.encroachment_removals (installation_id, reason, removed_by) values (p_id, p_reason, (select auth.uid()));
end;
$$;

create function private.restore_encroachment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('payments', 'admin', 'manager') then raise exception 'Not allowed.'; end if;
  update public.encroachment_removals set restored_by = (select auth.uid()), restored_at = now()
    where installation_id = p_id and restored_at is null;
  if not found then raise exception 'This customer is not deleted.'; end if;
end;
$$;

-- 5) The Deleted list: the customer, what was paid, the note, who and when. Newest first.
create function private.encroachment_removed()
returns table (id uuid, task_id text, customer_name text, customer_phone text, new_serial text, team text, payment_plan smallint,
  paid integer, reason text, removed_by_name text, removed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_role('payments', 'admin', 'manager') then raise exception 'Not allowed.'; end if;
  return query
    select i.id, i.task_id, i.customer_name, i.customer_phone, i.new_serial, i.team, i.payment_plan,
      coalesce((select sum(p.amount) from public.encroachment_payments p where p.installation_id = i.id and p.paid_on is not null), 0)::integer,
      x.reason, pr.full_name, x.removed_at
    from public.encroachment_removals x
    join public.installations i on i.id = x.installation_id
    left join public.profiles pr on pr.id = x.removed_by
    where x.restored_at is null
    order by x.removed_at desc, i.id;
end;
$$;

revoke execute on function private.remove_encroachment(uuid, text), private.restore_encroachment(uuid), private.encroachment_removed() from public, anon;
grant execute on function private.remove_encroachment(uuid, text), private.restore_encroachment(uuid), private.encroachment_removed() to authenticated;
create function public.remove_encroachment(p_id uuid, p_reason text) returns void
  language sql security invoker set search_path = '' as $$ select private.remove_encroachment(p_id, p_reason) $$;
create function public.restore_encroachment(p_id uuid) returns void
  language sql security invoker set search_path = '' as $$ select private.restore_encroachment(p_id) $$;
create function public.encroachment_removed()
returns table (id uuid, task_id text, customer_name text, customer_phone text, new_serial text, team text, payment_plan smallint,
  paid integer, reason text, removed_by_name text, removed_at timestamptz)
  language sql stable security invoker set search_path = '' as $$ select * from private.encroachment_removed() $$;
revoke execute on function public.remove_encroachment(uuid, text), public.restore_encroachment(uuid), public.encroachment_removed() from public, anon;
grant execute on function public.remove_encroachment(uuid, text), public.restore_encroachment(uuid), public.encroachment_removed() to authenticated;
