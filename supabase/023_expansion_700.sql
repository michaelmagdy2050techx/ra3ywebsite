-- 023: analytes for the expansion to 700 tests (result follow-up).
-- Run after 022_kidney_more.sql. Safe to run more than once.
-- Ranges differ by kit: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('fib4', '{fibro}', 'FIB-4', 'مؤشر FIB-4', 'FIB-4 index', '', 2, null, 1.3, null, null, 40),
  ('apri', '{fibro}', 'APRI', 'مؤشر APRI', 'APRI', '', 2, null, 0.5, null, null, 40),
  ('prealb', '{prealb}', 'Prealbumin', 'البري ألبومين', 'Prealbumin', 'mg/dL', 0, 20, 40, null, null, 40),
  ('cortpm', '{cortpm}', 'Cortisol PM', 'الكورتيزول بالليل', 'Evening cortisol', 'µg/dL', 1, null, 7.5, null, null, 120),
  ('ctx', '{ctx}', 'CTX', 'دلالة هدم العظام CTX', 'CTX', 'ng/mL', 2, null, 0.58, null, 0.57, 125),
  ('p1np', '{p1np}', 'P1NP', 'دلالة بناء العظام P1NP', 'P1NP', 'ng/mL', 0, 15, 80, null, null, 125),
  ('mma', '{mma}', 'MMA', 'حمض الميثيل مالونيك', 'Methylmalonic acid', 'µmol/L', 2, null, 0.4, null, null, 105),
  ('aluminium', '{aluminium}', 'Al', 'الألومنيوم', 'Aluminium', 'µg/L', 0, null, 10, null, null, 108),
  ('mpa', '{mpa}', 'MPA', 'مستوى الميكوفينولات', 'Mycophenolic acid', 'mg/L', 1, 1, 3.5, null, null, 150),
  ('tobra', '{tobra}', 'Tobramycin', 'مستوى التوبراميسين', 'Tobramycin', 'mg/L', 1, null, null, null, null, 150),
  ('vori', '{vori}', 'Voriconazole', 'مستوى الفوريكونازول', 'Voriconazole', 'mg/L', 1, 1, 5.5, null, null, 150),
  ('oxcarb', '{oxcarb}', 'MHD', 'مستوى الأوكسكاربازيبين', 'Oxcarbazepine (MHD)', 'mg/L', 1, 3, 35, null, null, 150),
  ('topira', '{topira}', 'Topiramate', 'مستوى التوبيرامات', 'Topiramate', 'mg/L', 1, 5, 20, null, null, 150),
  ('caffeine', '{caffeine}', 'Caffeine', 'مستوى الكافيين', 'Caffeine', 'mg/L', 1, 8, 20, null, null, 150),
  ('amio', '{amio}', 'Amiodarone', 'مستوى الأميودارون', 'Amiodarone', 'mg/L', 1, 0.5, 2.5, null, null, 150),
  ('cohb', '{cohb}', 'COHb', 'كربوكسي هيموجلوبين', 'Carboxyhaemoglobin', '%', 1, null, 3, null, null, 150),
  ('saa', '{saa}', 'SAA', 'الأميلويد A', 'Serum amyloid A', 'mg/L', 1, null, 6.4, null, null, 170),
  ('tryptase', '{tryptase}', 'Tryptase', 'التريبتيز', 'Tryptase', 'µg/L', 1, null, 11.4, null, null, 170),
  ('il6', '{il6}', 'IL-6', 'الإنترلوكين ٦', 'Interleukin-6', 'pg/mL', 1, null, 7, null, null, 170),
  ('aec', '{aec}', 'AEC', 'العدد المطلق للإيزينوفيل', 'Absolute eosinophils', '/µL', 0, 30, 350, null, null, 19),
  ('chr', '{chr}', 'CHr', 'هيموجلوبين الخلايا الشبكية', 'Reticulocyte Hb', 'pg', 1, 28, 35, null, null, 20),
  ('ipf', '{ipf}', 'IPF', 'نسبة الصفائح الصغيرة', 'Immature platelet fraction', '%', 1, 1, 5, null, null, 21),
  ('plasminogen', '{plasminogen}', 'Plasminogen', 'البلازمينوجين', 'Plasminogen', '%', 0, 75, 150, null, null, 35),
  ('cacorr', '{cacorr}', 'Ca corr', 'الكالسيوم المصحح', 'Corrected calcium', 'mg/dL', 1, 8.5, 10.5, null, null, 75)
on conflict (id) do nothing;

-- New panels reuse existing values.
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{liverfull}'::text[])))
where a.id in ('alp', 'tbil', 'dbil', 'alt', 'ast', 'alb', 'tp', 'ggt', 'pt', 'inr');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{pancprof}'::text[])))
where a.id in ('amylase', 'lipase');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{nafld}'::text[])))
where a.id in ('alt', 'ast', 'ggt', 'chol', 'tg', 'hdl', 'ldl', 'hba1c', 'fib4');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{pregthy}'::text[])))
where a.id in ('tsh', 'ft4', 'atpo');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{thyfollow}'::text[])))
where a.id in ('tsh', 'ft4');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{tgfollow}'::text[])))
where a.id in ('tsh');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{pcos}'::text[])))
where a.id in ('lh', 'fsh', 'testo', 'dheas', 'prl', 'insulin');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{menopause}'::text[])))
where a.id in ('fsh', 'lh', 'e2');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{ovres}'::text[])))
where a.id in ('amh', 'fsh', 'e2');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{bonepanel}'::text[])))
where a.id in ('ca', 'phos', 'alp', 'vitd', 'pth');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{vitprof}'::text[])))
where a.id in ('vitd', 'b12', 'folate', 'ferritin');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{b12fol}'::text[])))
where a.id in ('b12', 'folate');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{lithmon}'::text[])))
where a.id in ('lithium', 'creat', 'tsh', 'ca');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{clozmon}'::text[])))
where a.id in ('wbc', 'neut');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{mtxmon}'::text[])))
where a.id in ('hgb', 'wbc', 'plt', 'alt', 'ast', 'creat');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{tumorm}'::text[])))
where a.id in ('psa', 'fpsa', 'cea', 'afp', 'ca199');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{tumorf}'::text[])))
where a.id in ('ca125', 'ca153', 'cea', 'ca199');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{lupusprof}'::text[])))
where a.id in ('c3', 'c4');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{hbonly}'::text[])))
where a.id in ('hgb');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{pltonly}'::text[])))
where a.id in ('plt');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{wbcdiff}'::text[])))
where a.id in ('wbc', 'neut', 'lymph', 'mono', 'eos', 'baso');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{inrcheck}'::text[])))
where a.id in ('pt', 'inr');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{dmscreen}'::text[])))
where a.id in ('fbs', 'hba1c');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{ogttpreg}'::text[])))
where a.id in ('ogtt0', 'ogtt1', 'ogtt2');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{lipidnf}'::text[])))
where a.id in ('chol', 'tg', 'hdl', 'ldl');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{lipidkid}'::text[])))
where a.id in ('chol', 'tg', 'hdl', 'ldl');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{konly}'::text[])))
where a.id in ('k');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{naonly}'::text[])))
where a.id in ('na');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{precontrast}'::text[])))
where a.id in ('creat', 'egfr');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{stonepanel}'::text[])))
where a.id in ('ca', 'uric', 'phos', 'pth', 'creat');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{txfollow}'::text[])))
where a.id in ('creat', 'k', 'hgb', 'tacro');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{hbvfollow}'::text[])))
where a.id in ('alt', 'hbvpcr');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{checkup}'::text[])))
where a.id in ('hgb', 'wbc', 'plt', 'fbs', 'hba1c', 'alt', 'ast', 'creat', 'urea', 'chol', 'tg', 'hdl', 'ldl');
