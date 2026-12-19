-- 011: more diabetes & lipid analytes for result follow-up.
-- Run after 010_liver_kidney.sql. Safe to run more than once.
-- Dr. Nani must review the ranges (staff dashboard → «المعدلات الطبيعية»).
-- 100 g OGTT limits follow the Carpenter–Coustan criteria.

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('og100_0',  '{ogtt100}',   'OGTT100 0h', 'منحنى ١٠٠ جم – صايم',     '100 g OGTT fasting',   'mg/dL',  0, null, 95,   null, null, 56),
  ('og100_1',  '{ogtt100}',   'OGTT100 1h', 'منحنى ١٠٠ جم – ساعة',     '100 g OGTT 1 h',       'mg/dL',  0, null, 180,  null, null, 56),
  ('og100_2',  '{ogtt100}',   'OGTT100 2h', 'منحنى ١٠٠ جم – ساعتين',   '100 g OGTT 2 h',       'mg/dL',  0, null, 155,  null, null, 56),
  ('og100_3',  '{ogtt100}',   'OGTT100 3h', 'منحنى ١٠٠ جم – ٣ ساعات',  '100 g OGTT 3 h',       'mg/dL',  0, null, 140,  null, null, 56),
  ('insulinpp','{insulinpp}', 'Ins 2h',     'الإنسولين بعد الأكل',     '2-h insulin',          'µIU/mL', 1, null, null, null, null, 57),
  ('homa',     '{homa,insulin}','HOMA-IR',  'مؤشر مقاومة الإنسولين',   'HOMA-IR',              '',       2, null, 2.5,  null, null, 57),
  ('gad',      '{gad}',       'Anti-GAD',   'أجسام Anti-GAD',          'Anti-GAD',             'IU/mL',  1, null, 5,    null, null, 59),
  ('ia2',      '{ia2}',       'IA-2',       'أجسام IA-2',              'IA-2 antibodies',      'U/mL',   1, null, 7.5,  null, null, 59),
  ('bhb',      '{bhb}',       'BHB',        'الكيتونات في الدم',       'β-hydroxybutyrate',    'mmol/L', 2, null, 0.6,  null, null, 59),
  ('vldl',     '{vldl,lipid}','VLDL',       'VLDL',                    'VLDL cholesterol',     'mg/dL',  0, 5,    40,   null, null, 84),
  ('nonhdl',   '{vldl,lipid}','non-HDL',    'الكوليسترول غير النافع',  'Non-HDL cholesterol',  'mg/dL',  0, null, 130,  null, null, 84),
  ('cholhdl',  '{lipid}',     'TC/HDL',     'نسبة الكوليسترول/HDL',    'Cholesterol/HDL ratio','',       1, null, 5.0,  null, null, 84),
  ('sdldl',    '{sdldl}',     'sd-LDL',     'الكوليسترول الصغير الكثيف','Small dense LDL',     'mg/dL',  0, null, 50,   null, null, 85)
on conflict (id) do nothing;

-- Direct LDL is still LDL: link it to the existing LDL analyte.
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{ldldirect}'::text[])))
where a.id = 'ldl';
