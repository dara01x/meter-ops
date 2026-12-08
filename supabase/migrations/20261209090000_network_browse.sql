-- Phase 7 (approved by Dara 2026-12-08): browse and search the network.
-- Additive: two read-only views with counts, and a search key on customers and transformer details
-- (Arabic letters folded so أ/إ/آ = ا, ى = ي, ة = ه).

alter table public.customers add column search_key text generated always as (
  translate(lower(coalesce(name, '') || ' ' || coalesce(account_no, '') || ' ' || coalesce(meter_no, '') || ' ' || coalesce(phone, '')), 'أإآىة', 'ااايه')
) stored;
alter table public.transformer_details add column search_key text generated always as (
  translate(lower(code || ' ' || coalesce(place, '') || ' ' || coalesce(serial, '')), 'أإآىة', 'ااايه')
) stored;

-- Feeders with their counts (the caller's own rules apply to every table read)
create view public.network_feeders with (security_invoker = true) as
select f.id, f.value as name, fd.number, fd.area, fd.needs_check,
  (select count(*) from public.lookup_options t where t.feeder_id = f.id and t.kind = 'transformer') as transformers,
  (select count(*) from public.customers c join public.lookup_options t on t.id = c.transformer_id where t.feeder_id = f.id) as customers,
  (select count(*) from public.customers c join public.lookup_options t on t.id = c.transformer_id where t.feeder_id = f.id and c.kind = 'regular') as regular
from public.lookup_options f
join public.feeder_details fd on fd.feeder_id = f.id
where f.kind = 'feeder';

-- Transformers with their details and customer counts
create view public.network_transformers with (security_invoker = true) as
select t.id, t.value as name, t.feeder_id, f.value as feeder_name, td.code, td.capacity_kva, td.kind, td.origin, td.serial, td.pole_no,
  td.place, td.qualified, td.supply, td.hv_fuse, td.lv_breaker, td.arrester, td.cable, td.notes, td.latitude, td.longitude,
  td.needs_check, td.search_key,
  (select count(*) from public.customers c where c.transformer_id = t.id) as customers,
  (select count(*) from public.customers c where c.transformer_id = t.id and c.kind = 'regular') as regular
from public.lookup_options t
join public.transformer_details td on td.transformer_id = t.id
left join public.lookup_options f on f.id = t.feeder_id
where t.kind = 'transformer';

grant select on public.network_feeders, public.network_transformers to authenticated;
revoke all on public.network_feeders, public.network_transformers from anon;
