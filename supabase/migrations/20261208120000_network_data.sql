-- Phase 6 (design v3 approved by Dara 2026-12-08: "Build now, load with marks"): the company's network data.
-- Feeders and transformers stay in lookup_options (the Lists, which tasks and the mini form already use); this adds
-- their details, the customers under each transformer, the load log and the questions waiting on the company.
-- Additive: new tables only. The data is loaded by the developers (an administrator account), never typed in the app.

-- 1) Feeder details (one row per feeder in lookup_options)
create table public.feeder_details (
  feeder_id bigint primary key references public.lookup_options(id) on delete cascade,
  number text,                       -- the company's feeder number, e.g. '01'
  area text not null,                -- e.g. 'East Baqubah'
  needs_check text,                  -- why the office should check it (null = fine)
  source text,                       -- file it came from
  loaded_at timestamptz not null default now()
);

-- 2) Transformer details (one row per transformer in lookup_options)
create table public.transformer_details (
  transformer_id bigint primary key references public.lookup_options(id) on delete cascade,
  code text not null,                -- the company's number, e.g. 'T 01-01'
  capacity_kva integer,
  kind text,                         -- aerial, in a room, kiosk, ground…
  origin text,
  serial text,
  pole_no text,
  made_year text,
  place text,                        -- the place in words
  qualified text,                    -- the company's 'مؤهلة / غير مؤهلة'
  supply text,                       -- public / private
  hv_fuse text, lv_breaker text, arrester text, earth_rod text, cable text,
  notes text,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  raw jsonb not null default '{}'::jsonb,   -- every field as the file had it
  needs_check text,
  source text,
  loaded_at timestamptz not null default now()
);
create index transformer_details_code_idx on public.transformer_details (code);

-- 3) Customers (homes and shops) under their transformer
create table public.customers (
  id bigint generated always as identity primary key,
  transformer_id bigint references public.lookup_options(id) on delete set null,
  group_code text not null,          -- the file's transformer group, e.g. '14-05'
  kind text not null check (kind in ('regular', 'encroachment')),
  name text,
  account_no text,
  meter_no text,
  phone text,
  category text,                     -- home, shop, government…
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  raw jsonb not null default '{}'::jsonb,
  needs_check text,
  source text,
  loaded_at timestamptz not null default now()
);
create index customers_transformer_idx on public.customers (transformer_id);
create index customers_account_idx on public.customers (account_no);

-- 4) What was loaded, and the questions waiting on the company
create table public.network_loads (
  id bigint generated always as identity primary key,
  file_name text not null,
  area text,
  counts jsonb not null default '{}'::jsonb,
  loaded_by uuid references auth.users(id) on delete set null default auth.uid(),
  loaded_at timestamptz not null default now()
);
create table public.network_questions (
  id bigint generated always as identity primary key,
  load_id bigint references public.network_loads(id) on delete set null,
  question_ar text not null,
  question_en text not null,
  status text not null default 'waiting' check (status in ('waiting', 'answered')),
  answer text,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);

-- 5) Who: the office roles read; only the administrator loads (inserts/updates). Supervisors get their own
--    task's customers later (phase 12). Nothing here is open to anon.
alter table public.feeder_details enable row level security;
alter table public.transformer_details enable row level security;
alter table public.customers enable row level security;
alter table public.network_loads enable row level security;
alter table public.network_questions enable row level security;

grant select, insert, update on public.feeder_details, public.transformer_details, public.customers,
  public.network_loads, public.network_questions to authenticated;

create policy "feeder details read" on public.feeder_details for select to authenticated
  using ((select private.has_role('admin', 'planner', 'manager', 'office', 'control', 'engineer')));
create policy "feeder details load" on public.feeder_details for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create policy "transformer details read" on public.transformer_details for select to authenticated
  using ((select private.has_role('admin', 'planner', 'manager', 'office', 'control', 'engineer')));
create policy "transformer details load" on public.transformer_details for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create policy "customers read" on public.customers for select to authenticated
  using ((select private.has_role('admin', 'planner', 'manager', 'office', 'control', 'engineer')));
create policy "customers load" on public.customers for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create policy "network loads read" on public.network_loads for select to authenticated
  using ((select private.has_role('admin', 'planner', 'manager', 'office', 'control', 'engineer')));
create policy "network loads load" on public.network_loads for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create policy "network questions read" on public.network_questions for select to authenticated
  using ((select private.has_role('admin', 'planner', 'manager', 'office', 'control', 'engineer')));
create policy "network questions answer" on public.network_questions for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

-- 6) Counts for the Network page without reading every customer (security invoker: the caller's own rules apply)
create view public.network_counts with (security_invoker = true) as
select
  (select count(*) from public.feeder_details) as feeders,
  (select count(*) from public.transformer_details) as transformers,
  (select count(*) from public.customers) as customers,
  (select count(*) from public.customers where kind = 'regular') as regular,
  (select count(*) from public.customers where kind = 'encroachment') as encroachment,
  (select count(*) from public.transformer_details where needs_check is not null)
    + (select count(*) from public.customers where needs_check is not null) as to_check;
grant select on public.network_counts to authenticated;
revoke all on public.network_counts from anon;
