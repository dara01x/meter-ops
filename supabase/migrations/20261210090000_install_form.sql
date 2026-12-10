-- Phase 14 (approved by Dara 2026-12-10): the installation form in the app.
-- Additive: new nullable columns on public.installations (the mini form keeps working unchanged), a check
-- trigger, and four read functions for the supervisor's form. Customers and transformer details stay
-- closed to supervisors: the functions give the form only what it needs.

-- 1) Links for records sent from the app (null for the mini form's records)
alter table public.installations
  add column work_task uuid references public.tasks(id) on delete set null,
  add column customer_id bigint references public.customers(id) on delete set null,
  add column feeder_id bigint references public.lookup_options(id) on delete set null,
  add column transformer_id bigint references public.lookup_options(id) on delete set null,
  add column new_serial_scanned boolean not null default false,
  add column source text not null default 'mini' check (source in ('mini', 'app'));
create index installations_work_task_idx on public.installations (work_task);
create index installations_customer_idx on public.installations (customer_id);
create index installations_account_idx on public.installations (btrim(customer_account));

-- 2) Checks on every new record. Runs before private.installation_code (trigger names sort alphabetically).
create function private.installation_check()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  t public.tasks;
  c public.customers;
begin
  -- Nobody sends a record already reviewed: the office decides that (mini form and app alike).
  new.status := 'pending'; new.review_note := null; new.reviewed_by := null; new.reviewed_at := null;
  new.submitted_at := now();
  if new.work_task is null then
    new.source := 'mini';
    return new; -- the mini form's records: its own rules, as before
  end if;

  -- The same record sent twice (the phone retried): keep the first, quietly.
  if exists (select 1 from public.installations i where i.client_id = new.client_id) then
    return null;
  end if;

  select * into t from public.tasks where id = new.work_task;
  if not found or t.supervisor_id is distinct from (select auth.uid()) then
    raise exception 'This task is not yours.';
  end if;
  if t.status <> 'in_progress' then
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
revoke execute on function private.installation_check() from public, anon, authenticated;
create trigger installation_check before insert on public.installations
  for each row execute function private.installation_check();

-- 3) Read functions for the form. The work is done in private (security definer, role checked);
--    the public wrappers are what the app calls.

-- The task's transformers with their place, for "nearest transformer".
create function private.form_task_transformers(p_task uuid)
returns json language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.tasks t where t.id = p_task
                 and (t.supervisor_id = (select auth.uid()) or private.has_role('admin', 'planner', 'office'))) then
    raise exception 'This task is not yours.';
  end if;
  return (select coalesce(json_agg(json_build_object('id', o.id, 'code', coalesce(d.code, o.value),
      'lat', d.latitude, 'lng', d.longitude) order by o.value), '[]')
    from public.task_transformers tt
    join public.lookup_options o on o.id = tt.transformer_id
    left join public.transformer_details d on d.transformer_id = o.id
    where tt.task_id = p_task);
end;
$$;

-- The customers nearest to a point (no phone numbers), with any meter already installed for them.
create function private.form_customers_near(p_lat double precision, p_lng double precision, p_limit integer)
returns json language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_role('supervisor', 'admin') then raise exception 'Not allowed.'; end if;
  return (select coalesce(json_agg(x order by x.distance_m), '[]') from (
    select c.id, c.name, c.account_no, c.meter_no, c.kind, c.category, c.latitude as lat, c.longitude as lng,
      round(111320 * sqrt(power(c.latitude - p_lat, 2) + power((c.longitude - p_lng) * cos(radians(p_lat)), 2)))::int as distance_m,
      (select i.task_id from public.installations i
        where i.customer_id = c.id or (c.account_no is not null and btrim(i.customer_account) = c.account_no)
        order by i.submitted_at desc limit 1) as installed
    from public.customers c
    where c.latitude between p_lat - 0.006 and p_lat + 0.006
      and c.longitude between p_lng - 0.007 and p_lng + 0.007
    order by power(c.latitude - p_lat, 2) + power((c.longitude - p_lng) * cos(radians(p_lat)), 2)
    limit least(greatest(coalesce(p_limit, 8), 1), 30)) x);
end;
$$;

-- Customers that match every word typed (name, account, old meter; Arabic letters folded as in Browse).
create function private.form_customers_find(p_q text, p_lat double precision, p_lng double precision)
returns json language plpgsql stable security definer set search_path = ''
as $$
declare w text; words text[];
begin
  if not private.has_role('supervisor', 'admin') then raise exception 'Not allowed.'; end if;
  words := array(select x from unnest(regexp_split_to_array(
    translate(lower(btrim(coalesce(p_q, ''))), 'أإآىة٠١٢٣٤٥٦٧٨٩', 'ااايه0123456789'), '\s+')) x where x <> '');
  if coalesce(array_length(words, 1), 0) = 0 then return '[]'; end if;
  return (select coalesce(json_agg(x), '[]') from (
    select c.id, c.name, c.account_no, c.meter_no, c.kind, c.category, c.latitude as lat, c.longitude as lng,
      case when p_lat is null then null else
        round(111320 * sqrt(power(c.latitude - p_lat, 2) + power((c.longitude - p_lng) * cos(radians(p_lat)), 2)))::int end as distance_m,
      (select i.task_id from public.installations i
        where i.customer_id = c.id or (c.account_no is not null and btrim(i.customer_account) = c.account_no)
        order by i.submitted_at desc limit 1) as installed
    from public.customers c
    where (select bool_and(c.search_key like '%' || ww || '%') from unnest(words) ww)
    order by c.name nulls last, c.id
    limit 20) x);
end;
$$;

-- Before sending: is this new meter number already used, does this account already have a meter,
-- and is the account in the network data? (The unique index still has the last word on the number.)
create function private.form_precheck(p_serial text, p_account text, p_customer bigint)
returns json language plpgsql stable security definer set search_path = ''
as $$
declare s json; a json; known boolean;
begin
  if not private.has_role('supervisor', 'admin', 'office') then raise exception 'Not allowed.'; end if;
  select json_build_object('code', i.task_id, 'team', i.team, 'at', i.submitted_at) into s
    from public.installations i where lower(btrim(i.new_serial)) = lower(btrim(coalesce(p_serial, ''))) limit 1;
  select json_build_object('code', i.task_id, 'at', i.submitted_at) into a
    from public.installations i
    where (p_customer is not null and i.customer_id = p_customer)
       or (coalesce(btrim(p_account), '') <> '' and btrim(i.customer_account) = btrim(p_account))
    order by i.submitted_at desc limit 1;
  known := coalesce(btrim(p_account), '') = ''
    or exists (select 1 from public.customers c where c.account_no = btrim(p_account));
  return json_build_object('serial', s, 'account', a, 'account_known', known);
end;
$$;

revoke execute on function private.form_task_transformers(uuid), private.form_customers_near(double precision, double precision, integer),
  private.form_customers_find(text, double precision, double precision), private.form_precheck(text, text, bigint) from public, anon;
grant execute on function private.form_task_transformers(uuid), private.form_customers_near(double precision, double precision, integer),
  private.form_customers_find(text, double precision, double precision), private.form_precheck(text, text, bigint) to authenticated;

create function public.form_task_transformers(p_task uuid) returns json
  language sql stable security invoker set search_path = '' as $$ select private.form_task_transformers(p_task) $$;
create function public.form_customers_near(p_lat double precision, p_lng double precision, p_limit integer default 8) returns json
  language sql stable security invoker set search_path = '' as $$ select private.form_customers_near(p_lat, p_lng, p_limit) $$;
create function public.form_customers_find(p_q text, p_lat double precision default null, p_lng double precision default null) returns json
  language sql stable security invoker set search_path = '' as $$ select private.form_customers_find(p_q, p_lat, p_lng) $$;
create function public.form_precheck(p_serial text, p_account text, p_customer bigint default null) returns json
  language sql stable security invoker set search_path = '' as $$ select private.form_precheck(p_serial, p_account, p_customer) $$;
revoke execute on function public.form_task_transformers(uuid), public.form_customers_near(double precision, double precision, integer),
  public.form_customers_find(text, double precision, double precision), public.form_precheck(text, text, bigint) from public, anon;
grant execute on function public.form_task_transformers(uuid), public.form_customers_near(double precision, double precision, integer),
  public.form_customers_find(text, double precision, double precision), public.form_precheck(text, text, bigint) to authenticated;
