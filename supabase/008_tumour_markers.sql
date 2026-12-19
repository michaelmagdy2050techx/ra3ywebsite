-- 008: more tumour-marker analytes for result follow-up.
-- Run after 007_urine_stool.sql. Safe to run more than once.
-- Cut-offs differ by kit: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('ca724',  '{ca724}',  'CA 72-4',  'دلالة CA 72-4',          'CA 72-4',               'U/mL',    1, null, 6.9,   null, null, 127),
  ('he4',    '{he4}',    'HE4',      'دلالة HE4',              'HE4',                   'pmol/L',  0, null, 140,   null, null, 127),
  ('roma',   '{he4}',    'ROMA',     'مؤشر ROMA',              'ROMA index',            '%',       1, null, null,  null, null, 127),
  ('b2m',    '{b2m}',    'β2M',      'بيتا ٢ ميكروجلوبيولين',  'Beta-2 microglobulin',  'mg/L',    2, 0.8,  2.2,   null, null, 128),
  ('kappa',  '{flc}',    'κ FLC',    'كابا الحرة',             'Free kappa',            'mg/L',    1, 3.3,  19.4,  null, null, 128),
  ('lambda', '{flc}',    'λ FLC',    'لامدا الحرة',            'Free lambda',           'mg/L',    1, 5.7,  26.3,  null, null, 128),
  ('klratio','{flc}',    'κ/λ',      'نسبة كابا/لامدا',        'Kappa/lambda ratio',    '',        2, 0.26, 1.65,  null, null, 128),
  ('nse',    '{nse}',    'NSE',      'دلالة NSE',              'NSE',                   'ng/mL',   1, null, 16.3,  null, null, 129),
  ('cyfra',  '{cyfra}',  'CYFRA',    'دلالة CYFRA 21-1',       'CYFRA 21-1',            'ng/mL',   1, null, 3.3,   null, null, 129),
  ('progrp', '{progrp}', 'ProGRP',   'دلالة ProGRP',           'ProGRP',                'pg/mL',   0, null, 65,    null, null, 129),
  ('scc',    '{scc}',    'SCC',      'دلالة SCC',              'SCC antigen',           'ng/mL',   1, null, 1.5,   null, null, 129),
  ('pivka',  '{pivka}',  'PIVKA-II', 'دلالة PIVKA-II',         'PIVKA-II',              'mAU/mL',  0, null, 40,    null, null, 129),
  ('chga',   '{chga}',   'CgA',      'الكروموجرانين أ',        'Chromogranin A',        'ng/mL',   0, null, 100,   null, null, 129),
  ('s100',   '{s100}',   'S-100',    'دلالة S-100',            'S-100',                 'µg/L',    3, null, 0.105, null, null, 129),
  ('hiaa',   '{hiaa}',   '5-HIAA',   'حمض 5-HIAA',             '24-h urine 5-HIAA',     'mg/24h',  1, 2,    9,     null, null, 129),
  ('vma',    '{vma}',    'VMA',      'حمض VMA',                '24-h urine VMA',        'mg/24h',  1, null, 6.8,   null, null, 129)
on conflict (id) do nothing;
