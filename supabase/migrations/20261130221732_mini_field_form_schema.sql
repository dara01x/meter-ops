-- Mini field form: people, dropdown lists, installations, private photo storage. Applied to the live project on 2026-11-30.

-- People: one row per login (supervisors, office reviewers, admin)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'supervisor' check (role in ('supervisor','office','admin')),
  team text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Role lookup that does not trigger RLS recursion
create function public.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid())
$$;
revoke execute on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

-- Dropdown values the office can manage (teams, feeders, transformers)
create table public.lookup_options (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('team','feeder','transformer')),
  value text not null,
  created_at timestamptz not null default now(),
  unique (kind, value)
);
alter table public.lookup_options enable row level security;

insert into public.lookup_options (kind, value) values
  ('team','Team 01'),('team','Team 02'),('team','Team 03');

-- One row per installed meter
create table public.installations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,
  task_id text not null,
  team text not null,
  customer_account text not null,
  customer_name text,
  area text not null,
  feeder text not null,
  transformer text not null,
  meter_type text not null check (meter_type in ('single_phase','three_phase','ct')),
  old_serial text,
  old_reading numeric,
  new_serial text not null,
  new_reading numeric not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  gps_accuracy_m numeric,
  photo_old text,
  photo_new text not null,
  photo_final text not null,
  notes text,
  status text not null default 'pending' check (status in ('pending','approved','returned')),
  review_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  submitted_by uuid not null references auth.users(id) default auth.uid(),
  submitted_at timestamptz not null default now()
);
create unique index installations_new_serial_uniq on public.installations (lower(btrim(new_serial)));
create index installations_submitted_by_idx on public.installations (submitted_by);
create index installations_submitted_at_idx on public.installations (submitted_at desc);
create index installations_reviewed_by_idx on public.installations (reviewed_by);
alter table public.installations enable row level security;

-- Table access (API access to new tables is off by default)
grant select on public.profiles to authenticated;
grant select on public.lookup_options to authenticated;
grant insert, delete on public.lookup_options to authenticated;
grant select, insert on public.installations to authenticated;
grant update (status, review_note, reviewed_by, reviewed_at) on public.installations to authenticated;

-- profiles: see your own row; office and admin see everyone
create policy "profiles read own or office" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.my_role()) in ('office','admin'));

-- lookup_options: every signed-in person reads, office and admin manage
create policy "lookup read" on public.lookup_options
  for select to authenticated using (true);
create policy "lookup add by office" on public.lookup_options
  for insert to authenticated
  with check ((select public.my_role()) in ('office','admin'));
create policy "lookup delete by office" on public.lookup_options
  for delete to authenticated
  using ((select public.my_role()) in ('office','admin'));

-- installations
create policy "installations insert own" on public.installations
  for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and (select public.my_role()) in ('supervisor','admin')
  );
create policy "installations read own or office" on public.installations
  for select to authenticated
  using (
    submitted_by = (select auth.uid())
    or (select public.my_role()) in ('office','admin')
  );
create policy "installations review by office" on public.installations
  for update to authenticated
  using ((select public.my_role()) in ('office','admin'))
  with check ((select public.my_role()) in ('office','admin'));

-- Private photo storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('installation-photos','installation-photos', false, 10485760,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "photos upload to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'installation-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "photos read own or office" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'installation-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.my_role()) in ('office','admin')
    )
  );
