-- 021: more lipid analytes for result follow-up.
-- Run after 020_diabetes_more.sql. Safe to run more than once.
-- Ranges differ by kit: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('remnant',  '{remnant,lipid}', 'Remnant-C',  'الكوليسترول المتبقي',   'Remnant cholesterol',  'mg/dL',      0, null, 30,   null, null, 83),
  ('aip',      '{aip,lipid}',     'AIP',        'مؤشر تصلب الشرايين',    'Atherogenic index',    '',           2, null, 0.11, null, null, 83),
  ('apobra',   '{apo}',           'ApoB/A1',    'نسبة ApoB إلى ApoA1',   'ApoB / ApoA1 ratio',   '',           2, null, 0.9,  null, 0.8,  84),
  ('pcsk9',    '{pcsk9}',         'PCSK9',      'بروتين PCSK9',          'PCSK9',                'ng/mL',      0, null, null, null, null, 86),
  ('lppla2',   '{lppla2}',        'Lp-PLA2',    'إنزيم Lp-PLA2',         'Lp-PLA2 activity',     'nmol/min/mL',0, null, 225,  null, null, 86),
  ('oxldl',    '{oxldl}',         'ox-LDL',     'الكوليسترول المؤكسد',   'Oxidised LDL',         'U/L',        0, null, null, null, null, 86),
  ('omega3',   '{omega3}',        'O3 index',   'مؤشر أوميجا ٣',         'Omega-3 index',        '%',          1, 8,    null, null, null, 86)
on conflict (id) do nothing;

update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{lipidext}'::text[])))
where a.id in ('chol', 'tg', 'hdl', 'ldl', 'lpa', 'apob', 'hscrp');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{statinsafe}'::text[])))
where a.id in ('alt', 'ast', 'ck');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{aip}'::text[])))
where a.id in ('tg', 'hdl');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{chylo}'::text[])))
where a.id = 'tg';
