-- 010: more liver & kidney analytes for result follow-up.
-- Run after 009_vitamins_minerals.sql. Safe to run more than once.
-- Dr. Nani must review the ranges (staff dashboard → «المعدلات الطبيعية»).
-- Neonatal bilirubin has no range: it depends on the baby's age in hours.

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('nbili',   '{nbili}',        'Neo TSB',   'صفرا المولود',              'Neonatal bilirubin',     'mg/dL',    1, null, null, null, null, 65),
  ('a1at',    '{a1at}',         'A1AT',      'ألفا ١ أنتي تريبسين',       'Alpha-1 antitrypsin',    'mg/dL',    0, 90,   200,  null, null, 68),
  ('nt5',     '{nucleotidase}', '5NT',       'إنزيم ٥ نيوكليوتيديز',      '5''-nucleotidase',        'U/L',      0, 2,    17,   null, null, 68),
  ('ascalb',  '{ascitic}',      'Asc Alb',   'ألبومين مية البطن',         'Ascitic albumin',        'g/dL',     1, null, null, null, null, 68),
  ('saag',    '{ascitic}',      'SAAG',      'فرق الألبومين (SAAG)',      'SAAG',                   'g/dL',     1, null, null, null, null, 68),
  ('ascwbc',  '{ascitic}',      'Asc PMN',   'خلايا النيوتروفيل في المية','Ascitic neutrophils',    '/µL',      0, null, 250,  null, null, 68),
  ('ucreat',  '{ucreat}',       'U Creat',   'كرياتينين البول',           'Urine creatinine',       'mg/dL',    0, null, null, null, null, 78),
  ('u24na',   '{u24na}',        '24h U.Na',  'صوديوم بول ٢٤ ساعة',        '24-h urine sodium',      'mmol/24h', 0, 40,   220,  null, null, 78),
  ('u24k',    '{u24na}',        '24h U.K',   'بوتاسيوم بول ٢٤ ساعة',      '24-h urine potassium',   'mmol/24h', 0, 25,   125,  null, null, 78),
  ('u24phos', '{u24phos}',      '24h U.P',   'فوسفور بول ٢٤ ساعة',        '24-h urine phosphate',   'mg/24h',   0, 400,  1300, null, null, 78),
  ('u24mg',   '{u24mg}',        '24h U.Mg',  'ماغنسيوم بول ٢٤ ساعة',      '24-h urine magnesium',   'mg/24h',   0, 70,   120,  null, null, 78),
  ('pla2r',   '{pla2r}',        'PLA2R',     'أجسام Anti-PLA2R',          'Anti-PLA2R',             'RU/mL',    0, null, 14,   null, null, 79),
  ('antigbm', '{antigbm}',      'Anti-GBM',  'أجسام Anti-GBM',            'Anti-GBM',               'U/mL',     0, null, 20,   null, null, 79)
on conflict (id) do nothing;
