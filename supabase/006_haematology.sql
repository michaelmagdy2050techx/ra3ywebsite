-- 006: haematology & coagulation analytes for result follow-up.
-- Run after 005_immunology.sql. Safe to run more than once.
-- Ranges differ by analyser and reagent: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('mono',  '{cbc}',    'Mono',      'المونوسيت',              'Monocytes',             '%',        0, 2,    10,   null, null, 19),
  ('eos',   '{cbc}',    'Eos',       'الإيزينوفيل',            'Eosinophils',           '%',        0, 1,    6,    null, null, 19),
  ('baso',  '{cbc}',    'Baso',      'البازوفيل',              'Basophils',             '%',        0, 0,    2,    null, null, 19),
  ('mpv',   '{cbc}',    'MPV',       'متوسط حجم الصفائح',      'Mean platelet volume',  'fL',       1, 7.5,  11.5, null, null, 21),
  ('hba2',  '{hbelec}', 'HbA2',      'هيموجلوبين A2',          'HbA2',                  '%',        1, 1.5,  3.5,  null, null, 19),
  ('hbf',   '{hbelec}', 'HbF',       'هيموجلوبين F',           'HbF',                   '%',        1, null, 1.0,  null, null, 19),
  ('hbs',   '{hbelec}', 'HbS',       'هيموجلوبين S',           'HbS',                   '%',        1, null, 0,    null, null, 19),
  ('hapto', '{hapto}',  'Hapto',     'الهابتوجلوبين',          'Haptoglobin',           'mg/dL',    0, 30,   200,  null, null, 20),
  ('epo',   '{epo}',    'EPO',       'الإريثروبويتين',         'Erythropoietin',        'mIU/mL',   1, 4,    24,   null, null, 20),
  ('bt',    '{btct}',   'BT',        'زمن النزيف',             'Bleeding time',         'min',      1, 2,    7,    null, null, 28),
  ('ct',    '{btct}',   'CT',        'زمن التجلط',             'Clotting time',         'min',      1, 4,    10,   null, null, 28),
  ('tt',    '{tt}',     'TT',        'زمن الثرومبين',          'Thrombin time',         'sec',      1, 14,   21,   null, null, 29),
  ('fdp',   '{fdp}',    'FDP',       'نواتج تكسير الفيبرين',   'FDP',                   'µg/mL',    1, null, 5,    null, null, 33),
  ('f8',    '{f8}',     'F VIII',    'معامل التجلط الثامن',    'Factor VIII',           '%',        0, 50,   150,  null, null, 34),
  ('f9',    '{f9}',     'F IX',      'معامل التجلط التاسع',    'Factor IX',             '%',        0, 50,   150,  null, null, 34),
  ('vwf',   '{vwf}',    'vWF',       'عامل فون ويلبراند',      'Von Willebrand factor', '%',        0, 50,   160,  null, null, 34),
  ('protc', '{protc}',  'Prot C',    'بروتين سي',              'Protein C',             '%',        0, 70,   140,  null, null, 35),
  ('prots', '{prots}',  'Prot S',    'بروتين إس',              'Protein S',             '%',        0, 60,   140,  null, null, 35),
  ('at3',   '{at3}',    'AT III',    'مضاد الثرومبين ٣',       'Antithrombin III',      '%',        0, 80,   120,  null, null, 35)
on conflict (id) do nothing;

-- PT, INR and aPTT also belong to the coagulation profile.
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{coagprof}'::text[])))
where a.id in ('pt', 'inr', 'aptt');
