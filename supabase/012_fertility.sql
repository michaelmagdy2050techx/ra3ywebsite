-- 012: more hormone & fertility analytes for result follow-up.
-- Run after 011_sugar_lipids.sql. Safe to run more than once.
-- Dr. Nani must review the ranges (staff dashboard → «المعدلات الطبيعية»).
-- Prenatal screening and genetic tests report a risk or a finding, so they
-- have no analytes here.

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('inhibinb', '{inhibinb}', 'Inhibin B', 'الإنهيبين ب',             'Inhibin B',              'pg/mL', 0, 25,   325,  null, null, 98),
  ('prlrec',   '{macroprl}', 'PRL rec.',  'نسبة البرولاكتين بعد PEG', 'Prolactin recovery',     '%',     0, 60,   null, null, null, 98),
  ('dht',      '{dht}',      'DHT',       'داي هيدروتستوستيرون',      'Dihydrotestosterone',    'pg/mL', 0, 250,  990,  24,   368,  98),
  ('mar',      '{asa}',      'MAR',       'الأجسام المضادة للمنوي',   'MAR test',               '%',     0, null, 50,   null, null, 99),
  ('dfi',      '{dfi}',      'DFI',       'تكسير DNA المنوي',         'Sperm DNA fragmentation','%',     0, null, 30,   null, null, 99),
  ('dstcort',  '{dst}',      'Cort post-DST','الكورتيزول بعد الكبت',  'Cortisol after DST',     'µg/dL', 1, null, 1.8,  null, null, 100),
  ('salcort',  '{salcort}',  'Sal. cort', 'كورتيزول اللعاب',          'Salivary cortisol',      'µg/dL', 2, null, 0.15, null, null, 100),
  ('copeptin', '{copeptin}', 'Copeptin',  'الكوبيبتين',               'Copeptin',               'pmol/L',1, null, null, null, null, 101)
on conflict (id) do nothing;

-- The hormone profiles reuse the existing single-hormone analytes.
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{femprof}'::text[])))
where a.id in ('fsh', 'lh', 'e2', 'prl', 'tsh');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{maleprof}'::text[])))
where a.id in ('testo', 'fsh', 'lh', 'prl');
