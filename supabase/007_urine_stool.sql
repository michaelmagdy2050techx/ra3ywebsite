-- 007: urine & stool analytes for result follow-up (numeric ones only).
-- Run after 006_haematology.sql. Safe to run more than once.
-- Dr. Nani must review the ranges (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('una',      '{uelec}',      'U Na',      'صوديوم البول',          'Urine sodium',          'mmol/L',  0, null, null, null, null, 180),
  ('uk',       '{uelec}',      'U K',       'بوتاسيوم البول',        'Urine potassium',       'mmol/L',  0, null, null, null, null, 180),
  ('uosm',     '{uosm}',       'U Osm',     'أسمولية البول',         'Urine osmolality',      'mOsm/kg', 0, 50,   1200, null, null, 181),
  ('u24uric',  '{u24uric}',    '24h U.UA',  'يوريك بول ٢٤ ساعة',     '24-h urine uric acid',  'mg/24h',  0, 250,  750,  null, null, 182),
  ('u24ox',    '{ustonerisk}', '24h Ox',    'أوكسالات بول ٢٤ ساعة',  '24-h urine oxalate',    'mg/24h',  0, null, 40,   null, null, 183),
  ('u24cit',   '{ustonerisk}', '24h Cit',   'سترات بول ٢٤ ساعة',     '24-h urine citrate',    'mg/24h',  0, 320,  null, null, null, 183),
  ('uamylase', '{uamylase}',   'U Amylase', 'أميليز البول',          'Urine amylase',         'U/L',     0, null, null, null, null, 184),
  ('calpro',   '{calpro}',     'Calpro',    'الكالبروتكتين',         'Faecal calprotectin',   'µg/g',    0, null, 50,   null, null, 190),
  ('elastase', '{elastase}',   'FE-1',      'إيلاستيز البنكرياس',    'Faecal elastase',       'µg/g',    0, 200,  null, null, null, 191)
on conflict (id) do nothing;
