-- 003: more clinical chemistry analytes for result follow-up.
-- Run after 002_followup.sql. Safe to run more than once.
-- Ranges are common adult values: Dr. Nani must review them for the lab's
-- analysers and reagents (staff dashboard → «المعدلات الطبيعية»).

insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('g6pd',   '{g6pd}',   'G6PD',     'إنزيم G6PD',                 'G6PD',                  'U/g Hb',   1, 4.6,  13.5, null, null, 18),
  ('gct',    '{gct}',    'GCT',      'تحدي السكر ٥٠ جم (بعد ساعة)', 'Glucose challenge 1 h', 'mg/dL',    0, null, 140,  null, null, 58),
  ('fruct',  '{fruct}',  'Fructosamine','الفركتوزامين',            'Fructosamine',          'µmol/L',   0, 205,  285,  null, null, 59),
  ('cpep',   '{cpep}',   'C-pep',    'سي ببتيد',                    'C-peptide',             'ng/mL',    1, 1.1,  4.4,  null, null, 59),
  ('glob',   '{tp}',     'Glob',     'الجلوبيولين',                 'Globulin',              'g/dL',     1, 2.0,  3.5,  null, null, 67),
  ('ammonia','{ammonia}','NH3',      'الأمونيا',                    'Ammonia',               'µmol/L',   0, 11,   32,   null, null, 68),
  ('bileacid','{bileacid}','TBA',    'أحماض الصفرا',                'Total bile acids',      'µmol/L',   1, null, 10,   null, null, 68),
  ('che',    '{che}',    'ChE',      'الكولين استيريز',             'Cholinesterase',        'U/L',      0, 5300, 12900,null, null, 68),
  ('amylase','{amylase}','Amylase',  'الأميليز',                    'Amylase',               'U/L',      0, 28,   100,  null, null, 69),
  ('lipase', '{lipase}', 'Lipase',   'الليبيز',                     'Lipase',                'U/L',      0, 13,   60,   null, null, 69),
  ('cysc',   '{cysc}',   'Cys C',    'سيستاتين سي',                 'Cystatin C',            'mg/L',     2, 0.6,  1.0,  null, null, 71),
  ('ccr',    '{ccr}',    'CrCl',     'تصفية الكرياتينين',           'Creatinine clearance',  'mL/min',   0, 90,   140,  80,   125,  71),
  ('cl',     '{cl}',     'Cl',       'الكلوريد',                    'Chloride',              'mmol/L',   0, 98,   107,  null, null, 72),
  ('hco3',   '{hco3}',   'HCO3',     'البيكربونات',                 'Bicarbonate',           'mmol/L',   0, 22,   29,   null, null, 72),
  ('phos',   '{phos}',   'Phos',     'الفوسفور',                    'Phosphorus',            'mg/dL',    1, 2.5,  4.5,  null, null, 75),
  ('ica',    '{ica}',    'iCa',      'الكالسيوم المتأين',           'Ionized calcium',       'mmol/L',   2, 1.12, 1.32, null, null, 75),
  ('u24prot','{u24prot}','24h Prot', 'بروتين بول ٢٤ ساعة',          '24-h urine protein',    'mg/24h',   0, null, 150,  null, null, 76),
  ('upcr',   '{upcr}',   'UPCR',     'نسبة بروتين/كرياتينين البول', 'Urine protein/creat',   'mg/g',     0, null, 150,  null, null, 76),
  ('u24ca',  '{u24ca}',  '24h U.Ca', 'كالسيوم بول ٢٤ ساعة',         '24-h urine calcium',    'mg/24h',   0, 100,  300,  100,  250,  76),
  ('lactate','{lactate}','Lactate',  'حمض اللاكتيك',                'Lactate',               'mmol/L',   1, 0.5,  2.2,  null, null, 77),
  ('osm',    '{osm}',    'Osm',      'الأسمولية',                   'Serum osmolality',      'mOsm/kg',  0, 275,  295,  null, null, 77),
  ('lpa',    '{lpa}',    'Lp(a)',    'ليبوبروتين (أ)',              'Lipoprotein(a)',        'mg/dL',    0, null, 30,   null, null, 84),
  ('apoa1',  '{apo}',    'Apo A1',   'أبوليبوبروتين A1',            'Apolipoprotein A1',     'mg/dL',    0, 110,  180,  110,  205,  84),
  ('apob',   '{apo}',    'Apo B',    'أبوليبوبروتين B',             'Apolipoprotein B',      'mg/dL',    0, null, 100,  null, null, 84),
  ('pth',    '{pth}',    'PTH',      'هرمون الجار درقية',           'Parathyroid hormone',   'pg/mL',    0, 15,   65,   null, null, 105),
  ('transferrin','{transferrin}','Transferrin','الترانسفيرين',      'Transferrin',           'mg/dL',    0, 200,  360,  null, null, 113),
  ('tsat',   '{iron,transferrin}','TSAT','نسبة تشبع الترانسفيرين',  'Transferrin saturation','%',        0, 20,   50,   null, null, 113),
  ('zinc',   '{zinc}',   'Zn',       'الزنك',                       'Zinc',                  'µg/dL',    0, 70,   120,  null, null, 117),
  ('copper', '{copper}', 'Cu',       'النحاس',                      'Copper',                'µg/dL',    0, 70,   140,  80,   155,  117),
  ('cerulo', '{cerulo}', 'Cerulo',   'السيرولوبلازمين',             'Ceruloplasmin',         'mg/dL',    0, 20,   60,   null, null, 117),
  ('trop',   '{trop}',   'Trop I',   'التروبونين',                  'Troponin I',            'ng/mL',    3, null, 0.04, null, null, 140),
  ('ckmb',   '{ckmb}',   'CK-MB',    'إنزيم القلب CK-MB',           'CK-MB',                 'U/L',      0, null, 25,   null, null, 141),
  ('ck',     '{ck}',     'CK',       'إنزيم العضلات CPK',           'Creatine kinase',       'U/L',      0, 39,   308,  26,   192,  142),
  ('ldh',    '{ldh}',    'LDH',      'إنزيم LDH',                   'LDH',                   'U/L',      0, 140,  280,  null, null, 143),
  ('myo',    '{myo}',    'Myo',      'الميوجلوبين',                 'Myoglobin',             'ng/mL',    0, 28,   72,   25,   58,   144),
  ('bnp',    '{bnp}',    'NT-proBNP','هرمون ضعف القلب',             'NT-proBNP',             'pg/mL',    0, null, 125,  null, null, 145),
  ('hscrp',  '{hscrp}',  'hs-CRP',   'CRP عالي الحساسية',           'hs-CRP',                'mg/L',     1, null, 3,    null, null, 146),
  ('homocys','{homocys}','Hcy',      'الهوموسيستين',                'Homocysteine',          'µmol/L',   1, 5,    15,   null, null, 147),
  ('digoxin','{digoxin}','Digoxin',  'مستوى الديجوكسين',            'Digoxin',               'ng/mL',    1, 0.8,  2.0,  null, null, 150),
  ('lithium','{lithium}','Li',       'مستوى الليثيوم',              'Lithium',               'mmol/L',   2, 0.6,  1.2,  null, null, 151),
  ('valproate','{valproate}','VPA',  'مستوى الفالبروات',            'Valproic acid',         'µg/mL',    0, 50,   100,  null, null, 152),
  ('phenytoin','{phenytoin}','PHT',  'مستوى الفينيتوين',            'Phenytoin',             'µg/mL',    1, 10,   20,   null, null, 153),
  ('carbamazepine','{carbamazepine}','CBZ','مستوى الكاربامازيبين', 'Carbamazepine',         'µg/mL',    1, 4,    12,   null, null, 154)
on conflict (id) do nothing;

-- Link existing analytes to the new single-test and panel entries in the guide.
update public.analytes a set test_keys = (select array(select distinct unnest(a.test_keys || x.k)))
from (values
  ('tp',   '{tp}'::text[]), ('hdl', '{hdl}'), ('ldl', '{ldl}'),
  ('urea', '{kft}'), ('creat', '{kft}'), ('uric', '{kft}'), ('na', '{kft}'), ('k', '{kft}')
) as x(id, k)
where a.id = x.id;
