-- 009: vitamin & mineral analytes for result follow-up.
-- Run after 008_tumour_markers.sql. Safe to run more than once.
-- Ranges differ by method: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('vitd125',  '{vitd125}',  '1,25 D',   'فيتامين د النشط',       '1,25-(OH)2 vitamin D',  'pg/mL',   0, 18,   72,   null, null, 110),
  ('rbcfol',   '{rbcfol}',   'RBC Fol',  'الفوليك داخل الكرات',   'Red cell folate',       'ng/mL',   0, 140,  628,  null, null, 111),
  ('holotc',   '{holotc}',   'Active B12','فيتامين ب١٢ النشط',    'Active B12',            'pmol/L',  0, 35,   null, null, null, 111),
  ('vita',     '{vita}',     'Vit A',    'فيتامين أ',             'Vitamin A',             'µg/dL',   0, 30,   80,   null, null, 118),
  ('vite',     '{vite}',     'Vit E',    'فيتامين هـ',            'Vitamin E',             'mg/L',    1, 5.5,  17,   null, null, 118),
  ('vitk',     '{vitk}',     'Vit K1',   'فيتامين ك',             'Vitamin K1',            'ng/mL',   2, 0.1,  2.2,  null, null, 118),
  ('b1',       '{b1}',       'Vit B1',   'فيتامين ب١',            'Vitamin B1',            'nmol/L',  0, 70,   180,  null, null, 119),
  ('b6',       '{b6}',       'Vit B6',   'فيتامين ب٦',            'Vitamin B6',            'µg/L',    0, 5,    50,   null, null, 119),
  ('vitc',     '{vitc}',     'Vit C',    'فيتامين ج',             'Vitamin C',             'mg/dL',   1, 0.4,  2.0,  null, null, 119),
  ('selenium', '{selenium}', 'Se',       'السيلينيوم',            'Selenium',              'µg/L',    0, 70,   150,  null, null, 119),
  ('uiodine',  '{uiodine}',  'U Iodine', 'اليود في البول',        'Urinary iodine',        'µg/L',    0, 100,  300,  null, null, 119),
  ('lead',     '{lead}',     'Pb',       'الرصاص',                'Blood lead',            'µg/dL',   1, null, 5,    null, null, 120),
  ('mercury',  '{mercury}',  'Hg',       'الزئبق',                'Blood mercury',         'µg/L',    1, null, 10,   null, null, 120)
on conflict (id) do nothing;

-- Iron, TIBC, saturation and ferritin also belong to the iron profile.
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{ironprof}'::text[])))
where a.id in ('iron', 'tibc', 'tsat', 'ferritin');
