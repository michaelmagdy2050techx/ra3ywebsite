-- 004: thyroid & hormone analytes for result follow-up.
-- Run after 003_more_chemistry.sql. Safe to run more than once.
-- Ranges are common adult values and differ by method, age, sex and cycle
-- phase: Dr. Nani must review them (staff dashboard → «المعدلات الطبيعية»).
-- Hormones whose range depends on age or cycle phase have no range here.

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('t3',        '{t3}',        'T3',        'هرمون T3 الكلي',            'Total T3',               'ng/mL',     2, 0.8,  2.0,  null, null, 92),
  ('t4',        '{t4}',        'T4',        'هرمون T4 الكلي',            'Total T4',               'µg/dL',     1, 5.0,  12.0, null, null, 92),
  ('atpo',      '{atpo}',      'Anti-TPO',  'أجسام Anti-TPO',            'Anti-TPO',               'IU/mL',     0, null, 34,   null, null, 92),
  ('atg',       '{atg}',       'Anti-Tg',   'أجسام Anti-Tg',             'Anti-thyroglobulin',     'IU/mL',     0, null, 115,  null, null, 92),
  ('thyroglob', '{thyroglob}', 'Tg',        'الثيروجلوبيولين',           'Thyroglobulin',          'ng/mL',     1, 3.5,  77,   null, null, 92),
  ('trab',      '{trab}',      'TRAb',      'أجسام مستقبلات TSH',        'TSH receptor Ab',        'IU/L',      2, null, 1.75, null, null, 92),
  ('calcitonin','{calcitonin}','Calcitonin','الكالسيتونين',              'Calcitonin',             'pg/mL',     1, null, 8.4,  null, 5.0,  92),
  ('amh',       '{amh}',       'AMH',       'هرمون مخزون المبيض',        'AMH',                    'ng/mL',     2, null, null, null, null, 98),
  ('ftesto',    '{ftesto}',    'Free T',    'التستوستيرون الحر',         'Free testosterone',      'pg/mL',     1, 46,   224,  0.6,  6.8,  98),
  ('shbg',      '{shbg}',      'SHBG',      'SHBG',                      'SHBG',                   'nmol/L',    0, 18,   54,   26,   110,  98),
  ('dheas',     '{dheas}',     'DHEA-S',    'هرمون DHEA-S',              'DHEA-S',                 'µg/dL',     0, 80,   560,  35,   430,  99),
  ('ohp17',     '{ohp17}',     '17-OHP',    '١٧ هيدروكسي بروجستيرون',    '17-OH progesterone',     'ng/mL',     2, null, 2.2,  null, 1.0,  99),
  ('andro',     '{andro}',     'Andro',     'الأندروستينديون',           'Androstenedione',        'ng/mL',     2, 0.6,  3.1,  0.3,  3.3,  99),
  ('acth',      '{acth}',      'ACTH',      'هرمون ACTH',                'ACTH',                   'pg/mL',     1, 7.2,  63.3, null, null, 101),
  ('gh',        '{gh}',        'GH',        'هرمون النمو',               'Growth hormone',         'ng/mL',     2, null, 3.0,  null, 8.0,  101),
  ('igf1',      '{igf1}',      'IGF-1',     'عامل النمو IGF-1',          'IGF-1',                  'ng/mL',     0, null, null, null, null, 101),
  ('aldo',      '{aldo}',      'Aldo',      'الألدوستيرون',              'Aldosterone',            'ng/dL',     1, 4,    31,   null, null, 102),
  ('renin',     '{renin}',     'Renin',     'الرينين',                   'Renin',                  'µIU/mL',    1, null, null, null, null, 102),
  ('cort24',    '{cort24}',    'UFC',       'كورتيزول بول ٢٤ ساعة',      '24-h urine cortisol',    'µg/24h',    0, 4,    50,   null, null, 102),
  ('metan',     '{metan}',     'MN',        'الميتانفرين',               'Metanephrine',           'pg/mL',     0, null, 65,   null, null, 103),
  ('normetan',  '{metan}',     'NMN',       'النورميتانفرين',            'Normetanephrine',        'pg/mL',     0, null, 196,  null, null, 103),
  ('gastrin',   '{gastrin}',   'Gastrin',   'الجاسترين',                 'Gastrin',                'pg/mL',     0, null, 100,  null, null, 104)
on conflict (id) do nothing;
