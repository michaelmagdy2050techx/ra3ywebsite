-- 022: more kidney & electrolyte analytes for result follow-up.
-- Run after 021_lipids_more.sql. Safe to run more than once.
-- Ranges differ by analyser: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('egfr',     '{egfr,kft,renalfull}', 'eGFR',      'معدل الترشيح الكلوي',      'eGFR',                   'mL/min/1.73m²', 0, 90,   null, null, null, 72),
  ('bunratio', '{bunratio}',           'Urea/Cr',   'نسبة اليوريا للكرياتينين', 'Urea/creatinine ratio',  '',              0, 20,   70,   null, null, 72),
  ('agap',     '{aniongap}',           'AG',        'الفجوة الأيونية',          'Anion gap',              'mmol/L',        0, 8,    16,   null, null, 76),
  ('fena',     '{fena}',               'FENa',      'نسبة إخراج الصوديوم',      'FENa',                   '%',             1, null, 1,    null, null, 77),
  ('ureapre',  '{dialysis}',           'Urea pre',  'اليوريا قبل الغسيل',       'Pre-dialysis urea',      'mg/dL',         0, null, null, null, null, 71),
  ('ureapost', '{dialysis}',           'Urea post', 'اليوريا بعد الغسيل',       'Post-dialysis urea',     'mg/dL',         0, null, null, null, null, 71),
  ('urr',      '{dialysis}',           'URR',       'نسبة تنضيف اليوريا',       'Urea reduction ratio',   '%',             0, 65,   null, null, null, 71),
  ('ph',       '{abg}',                'pH',        'حموضة الدم pH',            'pH',                     '',              2, 7.35, 7.45, null, null, 78),
  ('pco2',     '{abg}',                'pCO2',      'ثاني أكسيد الكربون',       'pCO2',                   'mmHg',          0, 35,   45,   null, null, 78),
  ('po2',      '{abg}',                'pO2',       'الأكسجين',                 'pO2 (arterial)',         'mmHg',          0, 80,   100,  null, null, 78),
  ('ngal',     '{ngal}',               'NGAL',      'NGAL في البول',            'Urine NGAL',             'ng/mL',         0, null, 150,  null, null, 79),
  ('ualb24',   '{ualb24}',             'Alb 24h',   'الزلال الدقيق ٢٤ ساعة',    '24-h urine albumin',     'mg/24h',        0, null, 30,   null, null, 79)
on conflict (id) do nothing;

update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{renalfull}'::text[])))
where a.id in ('creat', 'urea', 'uric', 'na', 'k', 'ca', 'phos', 'mg', 'alb');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{dialysis}'::text[])))
where a.id in ('k', 'ca', 'phos', 'hgb', 'alb', 'pth', 'ferritin');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{bunratio}'::text[])))
where a.id in ('urea', 'creat');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{aniongap}'::text[])))
where a.id in ('na', 'cl', 'hco3');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{abg}'::text[])))
where a.id in ('hco3', 'na', 'k');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{fena}'::text[])))
where a.id in ('na', 'creat', 'una', 'ucreat');
