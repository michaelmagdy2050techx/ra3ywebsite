-- =====================================================================
--  002 — متابعة نتايج المريض  Patient result follow-up
--  Numeric result values per visit, so a patient's tests can be compared
--  over time. Run once after schema.sql (SQL Editor ← New query ← Run).
--
--  ⚠️ المعدلات الطبيعية دي معدلات شائعة للبالغين، لازم د. ناني تراجعها
--  وتعدّلها من اللوحة ← «المعدلات الطبيعية» حسب أجهزة وكواشف المعمل.
-- =====================================================================

-- What can be measured. test_keys links each value to the tests in
-- js/tests-data.js that produce it (e.g. ALT comes from "lft" and "alt").
create table public.analytes (
  id          text primary key,
  test_keys   text[] not null default '{}',
  code        text not null,
  name_ar     text not null,
  name_en     text,
  unit        text,
  decimals    int not null default 1 check (decimals between 0 and 3),
  ref_low     numeric,          -- null = no lower limit
  ref_high    numeric,          -- null = no upper limit
  ref_low_f   numeric,          -- female overrides (null = same as above)
  ref_high_f  numeric,
  sort_order  int not null default 0,
  active      boolean not null default true
);

-- One value per analyte per visit. The normal range is copied in when the
-- value is saved, so editing a range later never re-labels old results.
create table public.result_values (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders on delete cascade,
  analyte_id  text not null references public.analytes,
  value       numeric not null,
  ref_low     numeric,
  ref_high    numeric,
  entered_by  uuid default auth.uid() references public.staff on delete set null,
  entered_at  timestamptz not null default now(),
  unique (order_id, analyte_id)
);
create index result_values_order_idx on public.result_values (order_id);

create function public.tg_result_value() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.staff_role := public.my_role(); o record; a record;
begin
  select ord.status, pt.sex into o
    from public.orders ord join public.patients pt on pt.id = ord.patient_id
   where ord.id = coalesce(new.order_id, old.order_id);

  if auth.uid() is not null then
    if r is null or r not in ('admin', 'tech') then
      raise exception 'إدخال قيم النتايج مسموح للأخصائي أو المدير فقط' using errcode = '42501';
    end if;
    if o.status = 'cancelled' then
      raise exception 'الزيارة دي ملغية' using errcode = '42501';
    end if;
    if o.status = 'released' and r <> 'admin' then
      raise exception 'النتيجة اتعتمدت. التعديل بعد الاعتماد للمدير فقط' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;

  select * into a from public.analytes where id = new.analyte_id;
  if tg_op = 'INSERT' or new.analyte_id <> old.analyte_id then
    new.ref_low  := case when o.sex = 'f' and a.ref_low_f  is not null then a.ref_low_f  else a.ref_low  end;
    new.ref_high := case when o.sex = 'f' and a.ref_high_f is not null then a.ref_high_f else a.ref_high end;
  end if;
  new.entered_by := coalesce(auth.uid(), new.entered_by);
  new.entered_at := now();
  return new;
end $$;
create trigger result_values_guard before insert or update or delete on public.result_values
for each row execute function public.tg_result_value();

alter table public.analytes      enable row level security;
alter table public.result_values enable row level security;

create policy analytes_read  on public.analytes for select to authenticated using (public.is_staff());
create policy analytes_admin on public.analytes for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy rv_read   on public.result_values for select to authenticated using (public.is_staff());
create policy rv_insert on public.result_values for insert to authenticated with check (public.my_role() in ('admin', 'tech'));
create policy rv_update on public.result_values for update to authenticated using (public.my_role() in ('admin', 'tech')) with check (public.my_role() in ('admin', 'tech'));
create policy rv_delete on public.result_values for delete to authenticated using (public.my_role() in ('admin', 'tech'));

grant select, insert, update, delete on public.analytes, public.result_values to authenticated, service_role;
revoke all on public.analytes, public.result_values from anon;

-- ---------------------------------------------------------------------
-- Starting list: common adult reference ranges (conventional units).
-- id, tests, code, Arabic, English, unit, decimals, low, high, low F, high F, order
-- ---------------------------------------------------------------------
insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('hgb',   '{cbc}', 'Hb',    'الهيموجلوبين',            'Haemoglobin',          'g/dL',      1, 13.5, 17.5, 12.0, 15.5, 10),
  ('rbc',   '{cbc}', 'RBC',   'كرات الدم الحمراء',        'Red blood cells',      '×10⁶/µL',   2, 4.5,  5.9,  4.0,  5.2,  11),
  ('hct',   '{cbc}', 'HCT',   'الهيماتوكريت',             'Haematocrit',          '%',         1, 41,   53,   36,   46,   12),
  ('mcv',   '{cbc}', 'MCV',   'متوسط حجم الكرة الحمراء',  'MCV',                  'fL',        1, 80,   100,  null, null, 13),
  ('mch',   '{cbc}', 'MCH',   'متوسط هيموجلوبين الكرة',   'MCH',                  'pg',        1, 27,   33,   null, null, 14),
  ('mchc',  '{cbc}', 'MCHC',  'تركيز الهيموجلوبين',        'MCHC',                 'g/dL',      1, 32,   36,   null, null, 15),
  ('rdw',   '{cbc}', 'RDW',   'تفاوت حجم الكرات الحمراء',  'RDW',                  '%',         1, 11.5, 14.5, null, null, 16),
  ('wbc',   '{cbc}', 'WBC',   'كرات الدم البيضاء',         'White blood cells',    '×10³/µL',   1, 4.0,  11.0, null, null, 17),
  ('neut',  '{cbc}', 'Neut',  'النيوتروفيل',               'Neutrophils',          '%',         0, 40,   75,   null, null, 18),
  ('lymph', '{cbc}', 'Lymph', 'الليمفاويات',               'Lymphocytes',          '%',         0, 20,   45,   null, null, 19),
  ('plt',   '{cbc}', 'PLT',   'الصفائح الدموية',           'Platelets',            '×10³/µL',   0, 150,  450,  null, null, 20),
  ('esr',   '{esr}', 'ESR',   'سرعة الترسيب',              'ESR',                  'mm/hr',     0, 0,    15,   0,    20,   30),
  ('retic', '{retic}', 'Retic', 'الخلايا الشبكية',         'Reticulocytes',        '%',         1, 0.5,  2.5,  null, null, 31),
  ('pt',    '{pt}',  'PT',    'زمن البروثرومبين',          'Prothrombin time',     'sec',       1, 11,   13.5, null, null, 40),
  ('inr',   '{pt}',  'INR',   'نسبة السيولة INR',          'INR',                  '',          2, 0.8,  1.2,  null, null, 41),
  ('aptt',  '{ptt}', 'aPTT',  'زمن الثرومبوبلاستين',       'aPTT',                 'sec',       1, 25,   35,   null, null, 42),
  ('ddimer','{ddimer}', 'D-Dimer', 'دي-دايمر',            'D-Dimer',              'µg/mL FEU', 2, null, 0.5,  null, null, 43),
  ('fib',   '{fib}', 'Fib',   'الفيبرينوجين',              'Fibrinogen',           'mg/dL',     0, 200,  400,  null, null, 44),
  ('fbs',   '{fbs}', 'FBS',   'سكر صائم',                  'Fasting glucose',      'mg/dL',     0, 70,   100,  null, null, 50),
  ('pp',    '{pp}',  '2h-PP', 'سكر فاطر (بعد ساعتين)',      '2h post-prandial',     'mg/dL',     0, null, 140,  null, null, 51),
  ('rbs',   '{rbs}', 'RBS',   'سكر عشوائي',                'Random glucose',       'mg/dL',     0, 70,   140,  null, null, 52),
  ('hba1c', '{hba1c}', 'HbA1c', 'السكر التراكمي',          'HbA1c',                '%',         1, 4.0,  5.6,  null, null, 53),
  ('ogtt0', '{ogtt}', 'OGTT 0', 'منحنى السكر – صائم',      'OGTT fasting',         'mg/dL',     0, 70,   100,  null, null, 54),
  ('ogtt1', '{ogtt}', 'OGTT 1h', 'منحنى السكر – ساعة',     'OGTT 1 hour',          'mg/dL',     0, null, 180,  null, null, 55),
  ('ogtt2', '{ogtt}', 'OGTT 2h', 'منحنى السكر – ساعتين',   'OGTT 2 hours',         'mg/dL',     0, null, 140,  null, null, 56),
  ('insulin','{insulin}', 'Insulin', 'الإنسولين صائم',     'Fasting insulin',      'µIU/mL',    1, 2,    25,   null, null, 57),
  ('alt',   '{lft,alt}', 'ALT', 'إنزيم الكبد ALT',          'ALT (SGPT)',           'U/L',       0, null, 41,   null, 33,   60),
  ('ast',   '{lft,ast}', 'AST', 'إنزيم الكبد AST',          'AST (SGOT)',           'U/L',       0, null, 40,   null, 32,   61),
  ('alp',   '{lft,alp}', 'ALP', 'الفوسفاتيز القلوي',         'Alkaline phosphatase', 'U/L',       0, 44,   147,  null, null, 62),
  ('ggt',   '{ggt}', 'GGT',   'إنزيم GGT',                 'GGT',                  'U/L',       0, 8,    61,   5,    36,   63),
  ('tbil',  '{lft,bili}', 'T.Bil', 'الصفراء الكلية',        'Total bilirubin',      'mg/dL',     2, 0.1,  1.2,  null, null, 64),
  ('dbil',  '{lft,bili}', 'D.Bil', 'الصفراء المباشرة',      'Direct bilirubin',     'mg/dL',     2, null, 0.3,  null, null, 65),
  ('alb',   '{lft,alb}', 'Alb', 'الألبومين',               'Albumin',              'g/dL',      1, 3.5,  5.2,  null, null, 66),
  ('tp',    '{lft}', 'T.Prot', 'البروتين الكلي',            'Total protein',        'g/dL',      1, 6.0,  8.3,  null, null, 67),
  ('creat', '{creat}', 'Creat', 'الكرياتينين',             'Creatinine',           'mg/dL',     2, 0.7,  1.3,  0.6,  1.1,  70),
  ('urea',  '{urea}', 'Urea', 'اليوريا',                   'Urea',                 'mg/dL',     0, 15,   45,   null, null, 71),
  ('uric',  '{uric}', 'Uric', 'حمض اليوريك',               'Uric acid',            'mg/dL',     1, 3.4,  7.0,  2.4,  6.0,  72),
  ('na',    '{elec}', 'Na',   'الصوديوم',                  'Sodium',               'mmol/L',    0, 135,  145,  null, null, 73),
  ('k',     '{elec}', 'K',    'البوتاسيوم',                'Potassium',            'mmol/L',    1, 3.5,  5.1,  null, null, 74),
  ('ca',    '{ca}',  'Ca',    'الكالسيوم',                 'Calcium',              'mg/dL',     1, 8.6,  10.3, null, null, 75),
  ('acr',   '{acr}', 'ACR',   'زلال البول (ACR)',          'Albumin/creatinine',   'mg/g',      0, null, 30,   null, null, 76),
  ('chol',  '{lipid,chol}', 'Chol', 'الكوليسترول الكلي',   'Total cholesterol',    'mg/dL',     0, null, 200,  null, null, 80),
  ('tg',    '{lipid,tg}', 'TG',  'الدهون الثلاثية',         'Triglycerides',        'mg/dL',     0, null, 150,  null, null, 81),
  ('hdl',   '{lipid}', 'HDL', 'الكوليسترول النافع HDL',     'HDL',                  'mg/dL',     0, 40,   null, 50,   null, 82),
  ('ldl',   '{lipid}', 'LDL', 'الكوليسترول الضار LDL',      'LDL',                  'mg/dL',     0, null, 130,  null, null, 83),
  ('tsh',   '{tsh}', 'TSH',   'هرمون TSH',                 'TSH',                  'µIU/mL',    2, 0.4,  4.0,  null, null, 90),
  ('ft4',   '{ft4}', 'FT4',   'هرمون T4 الحر',             'Free T4',              'ng/dL',     2, 0.8,  1.8,  null, null, 91),
  ('ft3',   '{ft3}', 'FT3',   'هرمون T3 الحر',             'Free T3',              'pg/mL',     2, 2.3,  4.2,  null, null, 92),
  ('prl',   '{prl}', 'PRL',   'هرمون الحليب',              'Prolactin',            'ng/mL',     1, 4,    15,   4.8,  23.3, 93),
  ('fsh',   '{fsh}', 'FSH',   'هرمون FSH',                 'FSH',                  'mIU/mL',    1, null, null, null, null, 94),
  ('lh',    '{lh}',  'LH',    'هرمون LH',                  'LH',                   'mIU/mL',    1, null, null, null, null, 95),
  ('testo', '{testo}', 'Testo', 'التستوستيرون',            'Testosterone',         'ng/dL',     0, 300,  1000, 15,   70,   96),
  ('e2',    '{e2}',  'E2',    'الإستراديول',               'Oestradiol',           'pg/mL',     0, null, null, null, null, 97),
  ('prog',  '{prog}', 'Prog', 'البروجسترون',               'Progesterone',         'ng/mL',     1, null, null, null, null, 98),
  ('bhcg',  '{bhcg}', 'β-hCG', 'هرمون الحمل',              'β-hCG',                'mIU/mL',    0, null, null, null, null, 99),
  ('cortisol','{cortisol}', 'Cortisol', 'الكورتيزول الصبح', 'Morning cortisol',    'µg/dL',     1, 6,    23,   null, null, 100),
  ('vitd',  '{vitd}', 'Vit D', 'فيتامين د',                'Vitamin D',            'ng/mL',     1, 30,   100,  null, null, 110),
  ('b12',   '{b12}', 'B12',   'فيتامين ب١٢',               'Vitamin B12',          'pg/mL',     0, 200,  900,  null, null, 111),
  ('folate','{folate}', 'Folate', 'حمض الفوليك',           'Folate',               'ng/mL',     1, 3,    17,   null, null, 112),
  ('iron',  '{iron}', 'Iron', 'الحديد',                    'Serum iron',           'µg/dL',     0, 65,   175,  50,   170,  113),
  ('tibc',  '{iron}', 'TIBC', 'سعة ربط الحديد',            'TIBC',                 'µg/dL',     0, 250,  450,  null, null, 114),
  ('ferritin','{ferritin}', 'Ferritin', 'مخزون الحديد',    'Ferritin',             'ng/mL',     0, 24,   336,  11,   307,  115),
  ('mg',    '{mg}',  'Mg',    'الماغنسيوم',                'Magnesium',            'mg/dL',     1, 1.7,  2.2,  null, null, 116),
  ('psa',   '{psa}', 'PSA',   'دلالات البروستاتا',          'Total PSA',            'ng/mL',     2, null, 4,    null, null, 120),
  ('fpsa',  '{fpsa}', 'fPSA', 'PSA الحر',                  'Free PSA',             'ng/mL',     2, null, null, null, null, 121),
  ('cea',   '{cea}', 'CEA',   'دلالات CEA',                'CEA',                  'ng/mL',     1, null, 5,    null, null, 122),
  ('ca125', '{ca125}', 'CA-125', 'دلالات CA-125',          'CA-125',               'U/mL',      1, null, 35,   null, null, 123),
  ('ca199', '{ca199}', 'CA 19-9', 'دلالات CA 19-9',        'CA 19-9',              'U/mL',      1, null, 37,   null, null, 124),
  ('afp',   '{afp}', 'AFP',   'دلالات AFP',                'AFP',                  'ng/mL',     1, null, 10,   null, null, 125),
  ('ca153', '{ca153}', 'CA 15-3', 'دلالات CA 15-3',        'CA 15-3',              'U/mL',      1, null, 30,   null, null, 126),
  ('crp',   '{crp}', 'CRP',   'بروتين الالتهاب CRP',       'CRP',                  'mg/L',      1, null, 5,    null, null, 130),
  ('asot',  '{asot}', 'ASOT', 'أجسام الروماتيزم ASOT',     'ASOT',                 'IU/mL',     0, null, 200,  null, null, 131),
  ('rf',    '{rf}',  'RF',    'معامل الروماتويد',          'Rheumatoid factor',    'IU/mL',     0, null, 14,   null, null, 132);
