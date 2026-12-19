-- 015: more drug-level analytes for result follow-up.
-- Run after 014_cardiac.sql. Safe to run more than once.
-- Ranges are usual therapeutic targets; the target depends on the patient
-- and the protocol, so Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»). Timed levels have no range.

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('pheno',      '{pheno}',      'PB',        'الفينوباربيتال',          'Phenobarbital',        'µg/mL',  1, 15,   40,   null, null, 155),
  ('leve',       '{leve}',       'LEV',       'الليفيتيراسيتام',         'Levetiracetam',        'µg/mL',  1, 12,   46,   null, null, 155),
  ('lamo',       '{lamo}',       'LTG',       'اللاموتريجين',            'Lamotrigine',          'µg/mL',  1, 3,    15,   null, null, 155),
  ('clozapine',  '{clozapine}',  'CLZ',       'الكلوزابين',              'Clozapine',            'ng/mL',  0, 350,  600,  null, null, 156),
  ('theo',       '{theo}',       'Theo',      'الثيوفيلين',              'Theophylline',         'µg/mL',  1, 10,   20,   null, null, 157),
  ('vanco',      '{vanco}',      'Vanco',     'الفانكومايسين (قبل الجرعة)','Vancomycin trough',  'µg/mL',  1, 10,   20,   null, null, 158),
  ('gentat',     '{genta}',      'Genta T',   'الجنتاميسين قبل الجرعة',  'Gentamicin trough',    'µg/mL',  1, null, 1,    null, null, 158),
  ('gentap',     '{genta}',      'Genta P',   'الجنتاميسين بعد الجرعة',  'Gentamicin peak',      'µg/mL',  1, 5,    10,   null, null, 158),
  ('amikat',     '{amika}',      'Amika T',   'الأميكاسين قبل الجرعة',   'Amikacin trough',      'µg/mL',  1, null, 5,    null, null, 158),
  ('amikap',     '{amika}',      'Amika P',   'الأميكاسين بعد الجرعة',   'Amikacin peak',        'µg/mL',  1, 20,   35,   null, null, 158),
  ('tacro',      '{tacro}',      'FK',        'التاكروليمس',             'Tacrolimus',           'ng/mL',  1, 5,    15,   null, null, 159),
  ('cyclo',      '{cyclo}',      'CsA',       'السيكلوسبورين',           'Cyclosporine',         'ng/mL',  0, 100,  400,  null, null, 159),
  ('sirolimus',  '{sirolimus}',  'SRL/EVR',   'السيروليمس / الإيفيروليمس','Sirolimus/everolimus','ng/mL',  1, 3,    12,   null, null, 159),
  ('mtx',        '{mtx}',        'MTX',       'الميثوتركسات',            'Methotrexate',         'µmol/L', 2, null, null, null, null, 160),
  ('paracetamol','{paracetamol}','APAP',      'الباراسيتامول',           'Paracetamol',          'µg/mL',  0, null, null, null, null, 161),
  ('salicylate', '{salicylate}', 'SAL',       'الساليسيلات',             'Salicylate',           'mg/dL',  1, null, 30,   null, null, 161),
  ('ethanol',    '{ethanol}',    'EtOH',      'الكحول في الدم',          'Blood alcohol',        'mg/dL',  0, null, 10,   null, null, 162)
on conflict (id) do nothing;
