-- 005: virology & immunology analytes for result follow-up (numeric ones only;
-- positive/negative tests stay in the PDF report).
-- Run after 004_hormones.sql. Safe to run more than once.
-- Ranges and cut-offs differ by kit: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('hbsab',  '{hbsab}',  'Anti-HBs', 'مناعة فيروس بي',          'Anti-HBs',              'mIU/mL', 0, 10,   null, null, null, 160),
  ('hbvpcr', '{hbvpcr}', 'HBV DNA',  'كمية فيروس بي',           'HBV viral load',        'IU/mL',  0, null, null, null, null, 161),
  ('hcvpcr', '{hcvpcr}', 'HCV RNA',  'كمية فيروس سي',           'HCV viral load',        'IU/mL',  0, null, null, null, null, 162),
  ('pct',    '{pct}',    'PCT',      'البروكالسيتونين',         'Procalcitonin',         'ng/mL',  2, null, 0.5,  null, null, 165),
  ('dsdna',  '{dsdna}',  'dsDNA',    'أجسام Anti-dsDNA',        'Anti-dsDNA',            'IU/mL',  0, null, 30,   null, null, 170),
  ('ccp',    '{ccp}',    'Anti-CCP', 'أجسام Anti-CCP',          'Anti-CCP',              'U/mL',   0, null, 20,   null, null, 171),
  ('c3',     '{c3c4}',   'C3',       'المكمل C3',               'Complement C3',         'mg/dL',  0, 90,   180,  null, null, 172),
  ('c4',     '{c4}',     'C4',       'المكمل C4',               'Complement C4',         'mg/dL',  0, 10,   40,   null, null, 172),
  ('ttg',    '{ttg}',    'tTG IgA',  'حساسية القمح tTG',        'Anti-tTG IgA',          'U/mL',   0, null, 20,   null, null, 173),
  ('ige',    '{ige}',    'IgE',      'مستوى الحساسية IgE',      'Total IgE',             'IU/mL',  0, null, 100,  null, null, 174),
  ('igg',    '{igs}',    'IgG',      'الجسم المناعي IgG',       'IgG',                   'mg/dL',  0, 700,  1600, null, null, 175),
  ('iga',    '{igs}',    'IgA',      'الجسم المناعي IgA',       'IgA',                   'mg/dL',  0, 70,   400,  null, null, 175),
  ('igm',    '{igs}',    'IgM',      'الجسم المناعي IgM',       'IgM',                   'mg/dL',  0, 40,   230,  null, null, 175)
on conflict (id) do nothing;

-- C4 belongs to the C3/C4 entry in the test guide.
update public.analytes set test_keys = '{c3c4}' where id = 'c4' and test_keys = '{c4}';
