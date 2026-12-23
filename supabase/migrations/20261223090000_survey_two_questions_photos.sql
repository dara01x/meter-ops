-- Bill collector survey, second version (senior engineer 2026-12-22, client's answers 2026-12-23, diagram approved).
-- Design: https://claude.ai/artifact/LZxXbxGWLvuXcJPued4xLZ
--   * ميزانية is the OLD METER itself (the first version called it "account"): has_account is renamed has_meter.
--   * Two questions always asked, apart: a ميزانية? a ورقة كهرباء? Each yes needs its photo (required).
--   * Matching is asked only when both are there. No ميزانية = تجاوز, with or without a paper.
--   * With a ميزانية: نظامي (single or three phase, now required) or غير نظامي (which mismatch).
--   * Map colours: تجاوز red, غير نظامي orange, نظامي grey, green when a meter was installed there (an installed meter
--     sent within about 15 m of the point; worked out on reading, not stored).
-- Only house_surveys (ours, empty today) and a new photo bucket change. The mini form is untouched: its installations
-- are only read, its bucket is not used.

-- 1. The answers. has_paper is empty only on a survey made with the first version; those keep their old shape.
alter table public.house_surveys drop constraint house_surveys_shape;
alter table public.house_surveys rename column has_account to has_meter;
alter table public.house_surveys
  add column has_paper boolean,
  add column photo_meter text,
  add column photo_paper text;
alter table public.house_surveys drop column result;
alter table public.house_surveys add column result text generated always as (
  case when not has_meter then 'tajawuz' when has_paper is false then 'no_paper'
       when coupon_match then 'matching' else 'not_matching' end) stored;
comment on column public.house_surveys.has_meter is 'ميزانية: the old meter is there';
comment on column public.house_surveys.has_paper is 'ورقة كهرباء: the coupon / bill is there (empty: first version of the form)';

alter table public.house_surveys add constraint house_surveys_shape check (
  case when has_paper is null then
    photo_meter is null and photo_paper is null
    and ((not has_meter and coupon_match is null and nizami is null and phase is null and wrong is null)
      or (has_meter and coupon_match is not null and nizami is not null
          and ((nizami and wrong is null) or (not nizami and wrong is not null and phase is null))))
  else
    (photo_meter is not null) = has_meter
    and (photo_paper is not null) = has_paper
    and (coupon_match is not null) = (has_meter and has_paper)
    and (nizami is not null) = has_meter
    and (phase is not null) = coalesce(nizami, false)
    and (wrong is not null) = coalesce(not nizami, false)
  end);

-- 2. The photos: a private bucket. Path: <collector>/<survey>/<meter|paper>-<id>.jpg. Nobody replaces or deletes one.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('survey-photos', 'survey-photos', false, 10485760, array['image/jpeg'])
on conflict (id) do nothing;
create policy "survey photos read" on storage.objects for select to authenticated
  using (bucket_id = 'survey-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text
    or (select private.has_role('planner', 'engineer', 'manager', 'admin'))));
create policy "survey photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'survey-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(meter|paper)-[0-9a-f-]{36}\.jpg$'
    and (select private.has_role('collector', 'admin')));

-- 3. Save. The first version is removed, so an old open page cannot save without photos (it must be refreshed).
drop function public.save_house_survey(uuid, double precision, double precision, real, boolean, boolean, boolean, text, text, text);
drop function private.save_house_survey(uuid, double precision, double precision, real, boolean, boolean, boolean, text, text, text);

create function private.save_house_survey(p_id uuid, p_lat double precision, p_lng double precision, p_accuracy real,
  p_has_meter boolean, p_photo_meter text, p_has_paper boolean, p_photo_paper text, p_coupon_match boolean,
  p_nizami boolean, p_phase text, p_wrong text, p_comment text)
returns public.house_surveys language plpgsql security definer set search_path = '' as $$
declare r public.house_surveys; t bigint; me uuid := (select auth.uid()); k text; v text;
begin
  if not private.has_role('collector', 'admin') then raise exception 'Only a bill collector records surveys.'; end if;
  select * into r from public.house_surveys where id = p_id;
  if found then
    if r.collector_id is distinct from me then raise exception 'Not allowed.'; end if;
    return r;  -- sent again: the first one stands
  end if;
  if p_lat is null or p_lng is null then raise exception 'Take your location first.'; end if;
  if p_has_meter is null or p_has_paper is null then raise exception 'Answer: ميزانية and ورقة كهرباء.'; end if;
  p_comment := nullif(btrim(regexp_replace(coalesce(p_comment, ''), '\s+', ' ', 'g')), '');
  -- What does not apply is emptied; what applies must be there.
  if not p_has_meter then p_photo_meter := null; p_nizami := null; end if;
  if not p_has_paper then p_photo_paper := null; end if;
  if not (p_has_meter and p_has_paper) then p_coupon_match := null;
  elsif p_coupon_match is null then raise exception 'Answer: do they match?'; end if;
  if p_has_meter and p_nizami is null then raise exception 'Answer every question.'; end if;
  if p_nizami is true then
    p_wrong := null;
    if p_phase is null then raise exception 'Choose single or three phase.'; end if;
  elsif p_nizami is false then
    p_phase := null;
    if p_wrong is null then raise exception 'Choose what is wrong.'; end if;
  else p_phase := null; p_wrong := null; end if;
  -- Each photo: required on yes, this survey's own folder, and really uploaded.
  foreach k in array array['meter', 'paper'] loop
    if (k = 'meter' and not p_has_meter) or (k = 'paper' and not p_has_paper) then continue; end if;
    v := case k when 'meter' then p_photo_meter else p_photo_paper end;
    if v is null then raise exception 'Take the photo.'; end if;
    if v not like me::text || '/' || p_id::text || '/' || k || '-%'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'survey-photos' and o.name = v) then
      raise exception 'A photo was not uploaded. Try again.';
    end if;
  end loop;
  select td.transformer_id into t from public.transformer_details td
  where td.latitude is not null and td.longitude is not null
  order by power(td.latitude - p_lat, 2) + power((td.longitude - p_lng) * cos(radians(p_lat)), 2)
  limit 1;
  insert into public.house_surveys (id, collector_id, latitude, longitude, accuracy_m, has_meter, photo_meter, has_paper,
    photo_paper, coupon_match, nizami, phase, wrong, comment, transformer_id, feeder_id)
  values (p_id, me, p_lat, p_lng, p_accuracy, p_has_meter, p_photo_meter, p_has_paper, p_photo_paper, p_coupon_match,
    p_nizami, p_phase, p_wrong, p_comment, t, (select o.feeder_id from public.lookup_options o where o.id = t))
  returning * into r;
  return r;
end $$;
revoke execute on function private.save_house_survey(uuid, double precision, double precision, real, boolean, text, boolean, text, boolean, boolean, text, text, text) from public, anon;
grant execute on function private.save_house_survey(uuid, double precision, double precision, real, boolean, text, boolean, text, boolean, boolean, text, text, text) to authenticated;
create function public.save_house_survey(p_id uuid, p_lat double precision, p_lng double precision, p_accuracy real,
  p_has_meter boolean, p_photo_meter text, p_has_paper boolean, p_photo_paper text, p_coupon_match boolean,
  p_nizami boolean, p_phase text, p_wrong text, p_comment text)
returns public.house_surveys language sql security invoker set search_path = '' as $$
  select private.save_house_survey(p_id, p_lat, p_lng, p_accuracy, p_has_meter, p_photo_meter, p_has_paper, p_photo_paper,
    p_coupon_match, p_nizami, p_phase, p_wrong, p_comment)
$$;
revoke execute on function public.save_house_survey(uuid, double precision, double precision, real, boolean, text, boolean, text, boolean, boolean, text, text, text) from public, anon;
grant execute on function public.save_house_survey(uuid, double precision, double precision, real, boolean, text, boolean, text, boolean, boolean, text, text, text) to authenticated;

-- 4. The list: a collector his own; planner, engineer, manager and admin all. With the collector's name and the meter
--    installed there (nearest one within 15 m, not returned). Read in pages (rows p_from to p_to, counted from 0), so
--    the meter is looked up only for the rows of that page.
create function private.house_surveys_list(p_from integer, p_to integer)
returns table (id uuid, collector_id uuid, collector_name text, surveyed_at timestamptz, latitude double precision,
  longitude double precision, accuracy_m real, has_meter boolean, photo_meter text, has_paper boolean, photo_paper text,
  coupon_match boolean, nizami boolean, phase text, wrong text, comment text, result text, transformer_id bigint,
  feeder_id bigint, meter text)
language plpgsql stable security definer set search_path = '' as $$
declare staff boolean := private.has_role('planner', 'engineer', 'manager', 'admin'); me uuid := (select auth.uid());
begin
  if not staff and not private.has_role('collector') then raise exception 'Not allowed.'; end if;
  return query
    with page as materialized (
      select h.* from public.house_surveys h where staff or h.collector_id = me
      order by h.surveyed_at desc, h.id offset greatest(p_from, 0) limit least(greatest(p_to - p_from + 1, 0), 1000))
    select s.id, s.collector_id, p.full_name, s.surveyed_at, s.latitude, s.longitude, s.accuracy_m, s.has_meter,
      s.photo_meter, s.has_paper, s.photo_paper, s.coupon_match, s.nizami, s.phase, s.wrong, s.comment, s.result,
      s.transformer_id, s.feeder_id, m.task_id
    from page s
    left join public.profiles p on p.id = s.collector_id
    left join lateral (
      select i.task_id from public.installations i
      where i.status <> 'returned' and abs(i.latitude - s.latitude) < 0.0003 and abs(i.longitude - s.longitude) < 0.0004
        and 111320 * sqrt(power(i.latitude - s.latitude, 2) + power((i.longitude - s.longitude) * cos(radians(s.latitude)), 2)) <= 15
      order by power(i.latitude - s.latitude, 2) + power((i.longitude - s.longitude) * cos(radians(s.latitude)), 2)
      limit 1) m on true
    order by s.surveyed_at desc, s.id;
end $$;
revoke execute on function private.house_surveys_list(integer, integer) from public, anon;
grant execute on function private.house_surveys_list(integer, integer) to authenticated;
create function public.house_surveys_list(p_from integer, p_to integer)
returns table (id uuid, collector_id uuid, collector_name text, surveyed_at timestamptz, latitude double precision,
  longitude double precision, accuracy_m real, has_meter boolean, photo_meter text, has_paper boolean, photo_paper text,
  coupon_match boolean, nizami boolean, phase text, wrong text, comment text, result text, transformer_id bigint,
  feeder_id bigint, meter text)
language sql stable security invoker set search_path = '' as $$ select * from private.house_surveys_list(p_from, p_to) $$;
revoke execute on function public.house_surveys_list(integer, integer) from public, anon;
grant execute on function public.house_surveys_list(integer, integer) to authenticated;
