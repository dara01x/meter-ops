-- Bill collector survey (Dara 2026-12-21: diagram + maps approved, "Both are right. Start building.").
-- Design: https://claude.ai/artifact/LZxXbxGWLvuXcJPued4xLZ (boards "How it works", "How the maps look").
-- A new role 'collector' (Bill collector, جابي) visits each house before the install team and records a survey:
--   no ميزانية (account) → تجاوز; else the old meter matches the coupon or not (مطابق / غير مطابق), then نظامي
--   (meter and cable the same type; optional phase) or غير نظامي (single-phase meter on a three-phase cable, or the
--   opposite); an optional comment; the phone's location. Each survey is its own point, so houses that are not in the
--   network file get in too. Engineers, planner, manager and admin see every point; a collector sees his own.
-- Additive only. The mini form is untouched (one more allowed value in profiles.role; nothing it reads changes).

-- 1. The role.
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('supervisor', 'office', 'admin', 'planner', 'control', 'engineer', 'manager', 'viewer', 'payments', 'collector'));

-- The administrator can add Bill collectors (same function as 20261216200000, one more role).
create or replace function private.admin_create_user(p_email text, p_name text, p_role text, p_team text, p_password text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_name, ''));
  v_team text := nullif(btrim(coalesce(p_team, '')), '');
  v_code text;
begin
  if not private.has_role('admin') then raise exception 'Only the administrator adds people.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad email'; end if;
  if length(v_name) < 2 or length(v_name) > 120 then raise exception 'bad name'; end if;
  if p_role is null or p_role not in ('planner', 'supervisor', 'office', 'control', 'engineer', 'manager', 'payments', 'viewer', 'collector', 'admin') then
    raise exception 'bad role';
  end if;
  if v_team is not null and not exists (select 1 from public.lookup_options o where o.kind = 'team' and o.active and o.value = v_team) then
    raise exception 'bad team';
  end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'The password must have at least 8 characters.'; end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then raise exception 'email used'; end if;

  -- The sign-up check (private.check_signup) wants the team code; it removes it again before saving.
  select value into v_code from private.app_secrets where key = 'team_code';

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    jsonb_build_object('full_name', v_name, 'team', v_team, 'team_code', v_code),
    now(), now(), '', '', '', '', '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, 'email',
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false), now(), now());

  -- The profile was made by private.handle_new_user as a supervisor; give it the chosen role and team.
  update public.profiles set role = p_role, team = v_team where id = v_id;
  -- A new person starts with an empty history (the role/team lines just written are not real changes).
  delete from public.profile_changes where profile_id = v_id;
  return v_id;
end;
$$;
revoke execute on function private.admin_create_user(text, text, text, text, text) from public, anon;
grant execute on function private.admin_create_user(text, text, text, text, text) to authenticated;

create or replace function public.admin_create_user(p_email text, p_name text, p_role text, p_team text, p_password text)
returns uuid
language sql
security invoker
set search_path = ''
as $$ select private.admin_create_user(p_email, p_name, p_role, p_team, p_password); $$;
revoke execute on function public.admin_create_user(text, text, text, text, text) from public, anon;
grant execute on function public.admin_create_user(text, text, text, text, text) to authenticated;

-- 2. The surveys. One row per visit; the id is made on the phone, so sending twice saves once.
create table public.house_surveys (
  id uuid primary key,
  collector_id uuid references auth.users(id) on delete set null,
  surveyed_at timestamptz not null default now(),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m real check (accuracy_m >= 0),
  has_account boolean not null,                       -- ميزانية
  coupon_match boolean,                               -- مطابق لرقم القسيمة
  nizami boolean,                                     -- نظامي
  phase text check (phase in ('single', 'three')),    -- on نظامي, optional
  wrong text check (wrong in ('single_meter_three_cable', 'three_meter_single_cable')),  -- on غير نظامي
  comment text check (length(comment) <= 500),
  result text generated always as (
    case when not has_account then 'tajawuz' when coupon_match then 'matching' else 'not_matching' end) stored,
  transformer_id bigint references public.lookup_options(id) on delete set null,  -- nearest, set by the database
  feeder_id bigint references public.lookup_options(id) on delete set null,
  constraint house_surveys_shape check (
    (not has_account and coupon_match is null and nizami is null and phase is null and wrong is null)
    or (has_account and coupon_match is not null and nizami is not null
        and ((nizami and wrong is null) or (not nizami and wrong is not null and phase is null))))
);
create index house_surveys_collector_idx on public.house_surveys (collector_id, surveyed_at desc);
create index house_surveys_time_idx on public.house_surveys (surveyed_at desc);
create index house_surveys_transformer_idx on public.house_surveys (transformer_id);
create index house_surveys_feeder_idx on public.house_surveys (feeder_id);

alter table public.house_surveys enable row level security;
revoke all on public.house_surveys from anon, authenticated;
grant select on public.house_surveys to authenticated;
create policy "surveys read own" on public.house_surveys for select to authenticated
  using (collector_id = (select auth.uid()));
create policy "surveys read by staff" on public.house_surveys for select to authenticated
  using ((select private.has_role('planner', 'engineer', 'manager', 'admin')));

-- 3. Save a survey (collector or admin). Server time; the nearest transformer and its feeder are added here.
create or replace function private.save_house_survey(p_id uuid, p_lat double precision, p_lng double precision,
  p_accuracy real, p_has_account boolean, p_coupon_match boolean, p_nizami boolean, p_phase text, p_wrong text,
  p_comment text)
returns public.house_surveys language plpgsql security definer set search_path = '' as $$
declare r public.house_surveys; t bigint;
begin
  if not private.has_role('collector', 'admin') then raise exception 'Only a bill collector records surveys.'; end if;
  select * into r from public.house_surveys where id = p_id;
  if found then return r; end if;  -- sent again: the first one stands
  if p_lat is null or p_lng is null then raise exception 'Take your location first.'; end if;
  if p_has_account is null then raise exception 'Answer: does the house have a ميزانية?'; end if;
  p_comment := nullif(btrim(regexp_replace(coalesce(p_comment, ''), '\s+', ' ', 'g')), '');
  if not p_has_account then p_coupon_match := null; p_nizami := null; p_phase := null; p_wrong := null; end if;
  if p_has_account and (p_coupon_match is null or p_nizami is null) then raise exception 'Answer every question.'; end if;
  if p_nizami then p_wrong := null; elsif p_nizami = false then
    p_phase := null;
    if p_wrong is null then raise exception 'Choose what is wrong.'; end if;
  end if;
  select td.transformer_id into t from public.transformer_details td
  where td.latitude is not null and td.longitude is not null
  order by power(td.latitude - p_lat, 2) + power((td.longitude - p_lng) * cos(radians(p_lat)), 2)
  limit 1;
  insert into public.house_surveys (id, collector_id, latitude, longitude, accuracy_m, has_account, coupon_match, nizami,
    phase, wrong, comment, transformer_id, feeder_id)
  values (p_id, (select auth.uid()), p_lat, p_lng, p_accuracy, p_has_account, p_coupon_match, p_nizami, p_phase, p_wrong,
    p_comment, t, (select o.feeder_id from public.lookup_options o where o.id = t))
  returning * into r;
  return r;
end $$;
revoke execute on function private.save_house_survey(uuid, double precision, double precision, real, boolean, boolean, boolean, text, text, text) from public, anon;
grant execute on function private.save_house_survey(uuid, double precision, double precision, real, boolean, boolean, boolean, text, text, text) to authenticated;
create or replace function public.save_house_survey(p_id uuid, p_lat double precision, p_lng double precision,
  p_accuracy real, p_has_account boolean, p_coupon_match boolean, p_nizami boolean, p_phase text, p_wrong text,
  p_comment text)
returns public.house_surveys language sql security invoker set search_path = '' as $$
  select private.save_house_survey(p_id, p_lat, p_lng, p_accuracy, p_has_account, p_coupon_match, p_nizami, p_phase, p_wrong, p_comment)
$$;
revoke execute on function public.save_house_survey(uuid, double precision, double precision, real, boolean, boolean, boolean, text, text, text) from public, anon;
grant execute on function public.save_house_survey(uuid, double precision, double precision, real, boolean, boolean, boolean, text, text, text) to authenticated;

-- 4. The collector's map shows the houses of the network file (positions only are used on his map).
create policy "customers read by collector" on public.customers for select to authenticated
  using ((select private.has_role('collector')));
create policy "transformer details read by collector" on public.transformer_details for select to authenticated
  using ((select private.has_role('collector')));
create policy "feeder details read by collector" on public.feeder_details for select to authenticated
  using ((select private.has_role('collector')));
create policy "network loads read by collector" on public.network_loads for select to authenticated
  using ((select private.has_role('collector')));
