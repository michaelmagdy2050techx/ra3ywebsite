-- 017: viral load & tuberculin analytes for result follow-up.
-- Run after 016_rheumatology.sql. Safe to run more than once.
-- Positive/negative tests (COVID, flu, strep, ...) stay in the PDF report.

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('hivpcr',  '{hivpcr}',  'HIV RNA', 'كمية فيروس HIV',       'HIV viral load',          'copies/mL', 0, null, null, null, null, 163),
  ('mantoux', '{mantoux}', 'PPD',     'اختبار التيوبركلين',   'Tuberculin skin test',    'mm',        0, null, 10,   null, null, 164)
on conflict (id) do nothing;
