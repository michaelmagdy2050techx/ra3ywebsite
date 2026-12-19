-- 013: more thyroid analytes for result follow-up.
-- Run after 012_fertility.sql. Safe to run more than once.
-- Dr. Nani must review the ranges (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('ntsh', '{ntsh}', 'Neo TSH', 'TSH المولود',              'Neonatal TSH',            'µIU/mL', 1, null, 20,   null, null, 89),
  ('rt3',  '{rt3}',  'rT3',     'هرمون T3 العكسي',          'Reverse T3',              'ng/dL',  0, 10,   24,   null, null, 93),
  ('t3u',  '{t3u}',  'T3U',     'امتصاص T3',                'T3 uptake',               '%',      0, 24,   39,   null, null, 93),
  ('fti',  '{t3u}',  'FTI',     'مؤشر الثيروكسين الحر',     'Free thyroxine index',    '',       1, 1.2,  4.9,  null, null, 93),
  ('tbg',  '{tbg}',  'TBG',     'البروتين الحامل TBG',      'Thyroxine-binding globulin','µg/mL',0, 13,   30,   null, null, 93)
on conflict (id) do nothing;

update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{thyprof}'::text[])))
where a.id in ('tsh', 'ft3', 'ft4');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{thyantib}'::text[])))
where a.id in ('atpo', 'atg');
