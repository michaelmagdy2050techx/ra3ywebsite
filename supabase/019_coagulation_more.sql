-- 019: more coagulation analytes for result follow-up.
-- Run after 018_haematology_more.sql. Safe to run more than once.
-- Ranges differ by analyser and reagent: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('f2',     '{f2}',     'F II',    'معامل التجلط الثاني',     'Factor II',           '%',     0, 70,   120,  null, null, 34),
  ('f5',     '{f5}',     'F V',     'معامل التجلط الخامس',     'Factor V',            '%',     0, 70,   120,  null, null, 34),
  ('f7',     '{f7}',     'F VII',   'معامل التجلط السابع',     'Factor VII',          '%',     0, 70,   120,  null, null, 34),
  ('f10',    '{f10}',    'F X',     'معامل التجلط العاشر',     'Factor X',            '%',     0, 70,   120,  null, null, 34),
  ('f11',    '{f11}',    'F XI',    'معامل التجلط ١١',         'Factor XI',           '%',     0, 70,   120,  null, null, 34),
  ('f12',    '{f12}',    'F XII',   'معامل التجلط ١٢',         'Factor XII',          '%',     0, 70,   150,  null, null, 34),
  ('f13',    '{f13}',    'F XIII',  'معامل التجلط ١٣',         'Factor XIII',         '%',     0, 70,   140,  null, null, 34),
  ('f8inh',  '{f8inh}',  'FVIII Inh','مثبط معامل ٨',           'Factor VIII inhibitor','BU/mL',1, null, 0.5,  null, null, 34),
  ('antixa', '{antixa}', 'Anti-Xa', 'مستوى الهيبارين Anti-Xa', 'Anti-Xa',             'IU/mL', 2, null, null, null, null, 36)
on conflict (id) do nothing;

-- The thrombophilia screen shows protein C, protein S and antithrombin.
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{thromboprof}'::text[])))
where a.id in ('protc', 'prots', 'at3');
