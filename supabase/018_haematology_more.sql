-- 018: more haematology analytes for result follow-up.
-- Run after 017_infections.sql. Safe to run more than once.
-- Ranges differ by kit: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('stfr',  '{stfr}',  'sTfR',  'مستقبلات الترانسفيرين الذائبة', 'Soluble transferrin receptor', 'mg/L', 2, 0.76, 1.76, null, null, 20),
  ('methb', '{methb}', 'MetHb', 'الميثيموجلوبين',                'Methaemoglobin',              '%',    1, null, 1.5,  null, null, 20)
on conflict (id) do nothing;

-- The anaemia profile shows the CBC, reticulocytes, iron, ferritin, B12 and folate.
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{anemiaprof}'::text[])))
where 'cbc' = any(a.test_keys) or a.id in ('retic', 'iron', 'ferritin', 'b12', 'folate');
