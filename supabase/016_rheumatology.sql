-- 016: more immunology & rheumatology analytes for result follow-up.
-- Run after 015_drug_levels.sql. Safe to run more than once.
-- Cut-offs differ by kit: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»). Positive/negative tests stay
-- in the PDF report.

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('b2gp1', '{b2gp1}', 'β2GP1',  'أجسام بيتا ٢ جلايكوبروتين', 'Anti-β2 GP1',          'U/mL',     0, null, 20,   null, null, 176),
  ('igg4',  '{igg4}',  'IgG4',   'الجسم المناعي IgG4',        'IgG4',                 'mg/dL',    1, 3.9,  86.4, null, null, 176),
  ('ch50',  '{ch50}',  'CH50',   'نشاط المكملات CH50',        'CH50',                 'U/mL',     0, 41,   90,   null, null, 176),
  ('dgp',   '{ema}',   'DGP IgG','أجسام الجليادين DGP',       'Anti-DGP IgG',         'U/mL',     0, null, 20,   null, null, 177),
  ('cd4',   '{cd4}',   'CD4',    'خلايا CD4',                 'CD4 count',            'cells/µL', 0, 500,  1500, null, null, 178)
on conflict (id) do nothing;

update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{rheumprof}'::text[])))
where a.id in ('esr', 'crp', 'rf', 'asot', 'ccp');
