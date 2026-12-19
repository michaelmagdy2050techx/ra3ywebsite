-- 014: more heart & muscle analytes for result follow-up.
-- Run after 013_thyroid.sql. Safe to run more than once.
-- Dr. Nani must review the ranges (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('hstnt',    '{hstnt}',    'hs-TnT',   'تروبونين T عالي الحساسية', 'hs-Troponin T',      'ng/L',   0, null, 14,   null, null, 140),
  ('bnp32',    '{bnp32}',    'BNP',      'هرمون ضعف القلب BNP',      'BNP',                'pg/mL',  0, null, 100,  null, null, 145),
  ('aldolase', '{aldolase}', 'Aldolase', 'الألدولاز',                'Aldolase',           'U/L',    1, 1.0,  7.5,  null, null, 148),
  ('achr',     '{achr}',     'AChR Ab',  'أجسام الأسيتيل كولين',     'Anti-AChR',          'nmol/L', 2, null, 0.25, null, null, 149),
  ('umyo',     '{umyo}',     'U Myo',    'ميوجلوبين البول',          'Urine myoglobin',    'ng/mL',  0, null, 21,   null, null, 149)
on conflict (id) do nothing;

update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{cardpanel}'::text[])))
where a.id in ('trop', 'ckmb', 'ck', 'ldh');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{cardrisk}'::text[])))
where a.id in ('chol', 'tg', 'hdl', 'ldl', 'hscrp', 'lpa', 'homocys');
