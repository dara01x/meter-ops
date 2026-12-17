-- Mini form spelling clean-up (prepared 2026-12-17, tested in a rolled-back transaction: 363 records, one history line each, no status change).
-- NOT RUN: Dara "leave this for now". Run only when Dara says (planned for switch day). Spelling only, to the official list names.
update public.installations set
  feeder = case when feeder in ('الشهد -01','الشهيد - 01','الشهيد -01','الشهيد 01','الشهيد ٠١','الشهيد ١','الشهيد-01','الشهيد٠١','شهيد','شهيد١','شهید۱') then '01 - الشهيد' else feeder end,
  transformer = case when transformer ~ '^\s*[Tt]\s*0?1\s*[-–_]\s*\d{1,2}\s*$' then 'T 01-' || lpad(substring(transformer from '(\d{1,2})\s*$'), 2, '0') else transformer end,
  area = case when area in ('الحولی','حولي','الحواي','الحلي') then 'الحولي'
              when area in ('دور ضباط','دور الصباط','دور الضبط','دورالضباط') then 'دور الضباط'
              when area = 'دور الجاهزه' then 'دور الجاهزة' else area end
where feeder in ('الشهد -01','الشهيد - 01','الشهيد -01','الشهيد 01','الشهيد ٠١','الشهيد ١','الشهيد-01','الشهيد٠١','شهيد','شهيد١','شهید۱')
   or (transformer ~ '^\s*[Tt]\s*0?1\s*[-–_]\s*\d{1,2}\s*$' and transformer <> 'T 01-' || lpad(substring(transformer from '(\d{1,2})\s*$'), 2, '0'))
   or area in ('الحولی','حولي','الحواي','الحلي','دور ضباط','دور الصباط','دور الضبط','دورالضباط','دور الجاهزه');
