-- 020: more diabetes analytes for result follow-up.
-- Run after 019_coagulation_more.sql. Safe to run more than once.
-- Ranges differ by kit: Dr. Nani must review them
-- (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('ins0',       '{ogttins}',    'Ins 0',      'الإنسولين – صائم',         'Insulin fasting',   'µIU/mL', 1, 2,    25,   null, null, 57),
  ('ins1',       '{ogttins}',    'Ins 1h',     'الإنسولين – ساعة',         'Insulin 1 hour',    'µIU/mL', 1, null, null, null, null, 57),
  ('ins2',       '{ogttins}',    'Ins 2h',     'الإنسولين – ساعتين',       'Insulin 2 hours',   'µIU/mL', 1, null, null, null, null, 57),
  ('og5_3',      '{ogtt5h}',     'OGTT 3h',    'منحنى السكر – ٣ ساعات',    'OGTT 3 hours',      'mg/dL',  0, 70,   null, null, null, 56),
  ('og5_4',      '{ogtt5h}',     'OGTT 4h',    'منحنى السكر – ٤ ساعات',    'OGTT 4 hours',      'mg/dL',  0, 70,   null, null, null, 56),
  ('og5_5',      '{ogtt5h}',     'OGTT 5h',    'منحنى السكر – ٥ ساعات',    'OGTT 5 hours',      'mg/dL',  0, 70,   null, null, null, 56),
  ('galb',       '{galb}',       'GA',         'الألبومين السكري',         'Glycated albumin',  '%',      1, 11,   16,   null, null, 53),
  ('proinsulin', '{proinsulin}', 'Proinsulin', 'البرو إنسولين',            'Proinsulin',        'pmol/L', 1, 3,    20,   null, null, 58),
  ('znt8',       '{znt8}',       'ZnT8',       'أجسام ZnT8',               'ZnT8 antibodies',   'U/mL',   0, null, 15,   null, null, 59)
on conflict (id) do nothing;

-- Panels and curves reuse the existing sugar, kidney and lipid values.
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{fbspp}'::text[])))
where a.id in ('fbs', 'pp');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{diabprof}'::text[])))
where a.id in ('fbs', 'hba1c', 'creat', 'urea', 'chol', 'tg', 'hdl', 'ldl', 'acr');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{ogttins}'::text[])))
where a.id in ('ogtt0', 'ogtt1', 'ogtt2');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{ogtt5h}'::text[])))
where a.id in ('ogtt0', 'ogtt1', 'ogtt2');
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || '{hypopanel}'::text[])))
where a.id in ('rbs', 'insulin', 'cpep', 'bhb');
