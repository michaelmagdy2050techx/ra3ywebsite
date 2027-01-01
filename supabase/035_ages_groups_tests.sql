-- 035: السن بالشهور والأيام، المعدلات الطبيعية حسب السن، المجموعات الجاهزة، وتحاليل جديدة.
-- آمن لو اتشغل أكتر من مرة، ومش بيغيّر معدل أو مجموعة انت كاتبها.

-- 1) تاريخ ميلاد تقريبي (للأطفال اللي سنهم بالشهور أو الأيام)
alter table public.patients add column if not exists birth_date date;
create or replace function public.tg_patient_birth() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.birth_date is not null and (tg_op = 'INSERT' or new.birth_date is distinct from old.birth_date) then
    new.birth_year := extract(year from new.birth_date)::int;
  elsif tg_op = 'UPDATE' and new.birth_date is not null and new.birth_year is distinct from old.birth_year then
    new.birth_date := null; -- السن اتعدّل بالسنين
  end if;
  return new;
end $$;
drop trigger if exists patients_birth on public.patients;
create trigger patients_birth before insert or update on public.patients
for each row execute function public.tg_patient_birth();

-- 2) المعدل حسب السن بقى ليه وحدة: سنة y، شهر m، يوم d
alter table public.analyte_ranges add column if not exists age_unit text not null default 'y';
alter table public.analyte_ranges drop constraint if exists analyte_ranges_age_unit_check;
alter table public.analyte_ranges add constraint analyte_ranges_age_unit_check check (age_unit in ('y', 'm', 'd'));

-- أدق معدل للسن: الأيام، بعدها الشهور، بعدها السنين
create or replace function public.age_range(p_analyte text, p_sex text, p_year int, p_birth date, p_day date)
returns setof public.analyte_ranges
language sql stable security definer set search_path = public as $$
  select r.* from public.analyte_ranges r,
    lateral (select case when p_birth is not null then extract(year from age(p_day, p_birth))::int
                         else extract(year from p_day)::int - p_year end as y,
                    case when p_birth is not null then (extract(year from age(p_day, p_birth)) * 12 + extract(month from age(p_day, p_birth)))::int end as m,
                    case when p_birth is not null then p_day - p_birth end as d) a
   where r.analyte_id = p_analyte and (r.sex is null or r.sex = p_sex)
     and case r.age_unit when 'd' then a.d when 'm' then a.m else a.y end between r.age_min and r.age_max
   order by case r.age_unit when 'd' then 0 when 'm' then 1 else 2 end, (r.sex is null), (r.age_max - r.age_min)
   limit 1
$$;
revoke all on function public.age_range(text, text, int, date, date) from public, anon, authenticated;

create or replace function public.tg_result_value() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.staff_role := public.my_role(); o record; a record; g record;
begin
  select ord.status, pt.sex, pt.birth_year, pt.birth_date,
         (coalesce(ord.sample_at, ord.created_at) at time zone 'Africa/Cairo')::date as day into o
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
    select * into g from public.age_range(new.analyte_id, o.sex, o.birth_year, o.birth_date, o.day);
    if found then new.ref_low := g.ref_low; new.ref_high := g.ref_high; end if;
  end if;
  new.entered_by := coalesce(auth.uid(), new.entered_by);
  new.entered_at := now();
  return new;
end $$;

-- 3) التسجيل بياخد تاريخ الميلاد
CREATE OR REPLACE FUNCTION public.register_visit(p_patient_id uuid, p_patient jsonb, p_doctor_id uuid, p_discount numeric, p_paid numeric, p_notes text, p_tests jsonb, p_clinical jsonb DEFAULT '{}'::jsonb, p_due_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_account_type text DEFAULT 'individual'::text, p_account_name text DEFAULT NULL::text, p_sample_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_print_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_extra jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(order_id uuid, order_code text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare pid uuid := p_patient_id; oid uuid; c text; pno bigint;
        acc text := coalesce(nullif(p_account_type, ''), 'individual');
        smp timestamptz := coalesce(p_sample_at, now());
        ex jsonb := case when jsonb_typeof(p_extra) = 'object' then p_extra else '{}'::jsonb end;
begin
  if not public.is_staff() then
    raise exception 'غير مسموح' using errcode = '42501';
  end if;
  if coalesce(jsonb_array_length(p_tests), 0) = 0 then
    raise exception 'اختار تحليل واحد على الأقل' using errcode = '23514';
  end if;
  if acc in ('lab', 'contract') and coalesce(trim(p_account_name), '') = '' then
    raise exception 'اكتب اسم المعمل أو الجهة' using errcode = '23514';
  end if;
  if smp > now() + interval '10 minutes' then
    raise exception 'تاريخ استلام العينة لسه مجاش' using errcode = '23514';
  end if;
  if p_print_at is not null and p_print_at < smp then
    raise exception 'تاريخ الطباعة لازم يكون بعد استلام العينة' using errcode = '23514';
  end if;
  if p_due_at is not null and p_due_at < coalesce(p_print_at, smp) then
    raise exception 'تاريخ استلام النتيجة لازم يكون بعد الطباعة' using errcode = '23514';
  end if;
  if pid is null then
    -- الكود اللي اتحجز وقت كتابة الموبايل (لو لسه مش مستخدم)، وإلا كود جديد
    pno := case when coalesce(ex->>'patient_no', '') ~ '^[0-9]{1,12}$' then (ex->>'patient_no')::bigint end;
    if not public.patient_no_issued(pno)
       or exists (select 1 from public.patients where patient_no = pno) then
      pno := nextval('public.patient_no_seq');
    end if;
    insert into public.patients (patient_no, full_name, phone, sex, birth_year, birth_date, address)
    values (pno, trim(p_patient->>'full_name'), p_patient->>'phone',
            nullif(p_patient->>'sex', ''), nullif(p_patient->>'birth_year', '')::int, nullif(p_patient->>'birth_date', '')::date,
            nullif(trim(coalesce(ex->>'address', '')), ''))
    returning id into pid;
  elsif nullif(trim(coalesce(ex->>'address', '')), '') is not null then
    update public.patients set address = trim(ex->>'address') where id = pid;
  end if;
  insert into public.orders (patient_id, doctor_id, discount, paid, notes, clinical,
                             sample_at, print_at, due_at, account_type, account_name,
                             weight, height, pay_method, discount_code)
  values (pid, p_doctor_id,
          case when acc = 'free' then 0 else coalesce(p_discount, 0) end,
          case when acc = 'free' then 0 else coalesce(p_paid, 0) end,
          nullif(trim(p_notes), ''),
          case when jsonb_typeof(p_clinical) = 'object' then p_clinical else '{}'::jsonb end,
          smp, p_print_at, p_due_at,
          acc, case when acc in ('lab', 'contract') then trim(p_account_name) end,
          nullif(ex->>'weight', '')::numeric, nullif(ex->>'height', '')::numeric,
          coalesce(nullif(ex->>'pay_method', ''), 'cash'),
          nullif(upper(trim(coalesce(ex->>'discount_code', ''))), ''))
  returning id, code into oid, c;
  insert into public.order_tests (order_id, test_key, name, price)
  select oid, nullif(t->>'key', ''), t->>'name', coalesce((t->>'price')::numeric, 0)
    from jsonb_array_elements(p_tests) t;
  if acc = 'free' then
    update public.orders set discount = total where id = oid;
  end if;
  return query select oid, c;
end $function$;

-- 4) التقرير فيه السن بالشهور أو الأيام
create or replace function public.report_data(p_order uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', o.code,
    'status', o.status,
    'created_at', o.created_at,
    'sample_at', o.sample_at,
    'released_at', o.released_at,
    'comment', o.report_comment,
    'has_file', o.result_path is not null,
    'patient', jsonb_build_object('name', p.full_name, 'patient_no', p.patient_no, 'sex', p.sex, 'birth_year', p.birth_year,
                                  'birth_date', p.birth_date),
    'doctor', case when d.id is null then null else jsonb_build_object('name', d.name, 'title', d.title) end,
    'signer', case when s.id is null then null else jsonb_build_object('name', s.full_name, 'title', s.job_title_ar) end,
    'tests', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'test_key', t.test_key) order by t.id)
                         from public.order_tests t where t.order_id = o.id and not coalesce(t.not_drawn, false)), '[]'::jsonb),
    'values', coalesce((select jsonb_agg(jsonb_build_object(
                           'id', a.id, 'code', a.code, 'name_ar', a.name_ar, 'name_en', a.name_en, 'unit', a.unit,
                           'decimals', a.decimals, 'test_keys', a.test_keys, 'sort_order', a.sort_order,
                           'value', v.value, 'ref_low', v.ref_low, 'ref_high', v.ref_high) order by a.sort_order, a.id)
                         from public.result_values v join public.analytes a on a.id = v.analyte_id
                        where v.order_id = o.id), '[]'::jsonb),
    'texts', coalesce((select jsonb_agg(jsonb_build_object('test_key', x.test_key, 'rows', x.rows, 'note', x.note))
                         from public.text_results x where x.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  join public.patients p on p.id = o.patient_id
  left join public.doctors d on d.id = o.doctor_id
  left join public.staff s on s.id = o.released_by
  where o.id = p_order;
$$;
revoke all on function public.report_data(uuid) from public, anon, authenticated;

-- 5) تحاليل جديدة بنتيجة رقمية. اللي من غير معدل، اكتبه من «المعدلات الطبيعية» حسب المعمل اللي بيعمله
insert into public.analytes
  (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, ref_low_f, ref_high_f, sort_order) values
  ('uibc',     '{uibc}',     'UIBC',     'سعة الحديد غير المشبعة', 'UIBC',                    'µg/dL', 0, 110,  370,  null, null, 110),
  ('totlip',   '{totlip}',   'T. Lipids','الدهون الكلية',          'Total lipids',            'mg/dL', 0, 400,  800,  null, null, 60),
  ('estriol',  '{estriol}',  'uE3',      'الإستريول الحر',         'Unconjugated estriol',    'ng/mL', 2, null, null, null, null, 90),
  ('igd',      '{igd}',      'IgD',      'الجلوبيولين IgD',        'Immunoglobulin D',        'mg/dL', 1, null, null, null, null, 130),
  ('alpha2m',  '{alpha2m}',  'α2M',      'ألفا-٢ ماكروجلوبيولين',  'Alpha-2 macroglobulin',   'mg/dL', 0, null, null, null, null, 130),
  ('arsenic',  '{arsenic}',  'Arsenic',    'الزرنيخ',                'Arsenic',                 'µg/L',  1, null, null, null, null, 115),
  ('cadmium',  '{cadmium}',  'Cadmium',    'الكادميوم',              'Cadmium',                 'µg/L',  1, null, null, null, null, 115),
  ('chromium', '{chromium}', 'Chromium',    'الكروم',                 'Chromium',                'µg/L',  1, null, null, null, null, 115),
  ('cobalt',   '{cobalt}',   'Cobalt',    'الكوبالت',               'Cobalt',                  'µg/L',  1, null, null, null, null, 115),
  ('nickel',   '{nickel}',   'Nickel',    'النيكل',                 'Nickel',                  'µg/L',  1, null, null, null, null, 115),
  ('semgluc',  '{semgluc}',  'α-Gluc',   'ألفا جلوكوزيديز',        'Seminal alpha-glucosidase','mU/ejaculate', 0, 20, null, null, null, 95),
  ('uuacr',    '{uuacr}',    'U UA/Cr',  'حمض البوليك إلى الكرياتينين في البول', 'Urine uric acid / creatinine', 'mg/mg', 2, null, null, null, null, 75)
on conflict (id) do nothing;

-- 6) المعدلات حسب السن. بتتضاف بس للتحاليل اللي مفيهاش معدلات سن مكتوبة قبل كده.
-- (الأول بنشيل ٨ أمثلة قديمة من بيانات التجربة لو لسه موجودة زي ما هي)
delete from public.analyte_ranges r using (values
  ('hgb', null, 0, 12, 11, 14), ('wbc', null, 0, 12, 5, 15), ('plt', null, 0, 12, 150, 450), ('alt', null, 0, 12, 5, 30),
  ('creat', null, 0, 12, 0.3, 0.7), ('fbs', null, 0, 12, 60, 100), ('hgb', 'm', 65, 120, 12.5, 17), ('psa', 'm', 60, 120, 0, 4.5)
) as x(id, sex, a, b, lo, hi)
where r.analyte_id = x.id and r.sex is not distinct from x.sex and r.age_unit = 'y'
  and r.age_min = x.a and r.age_max = x.b and r.ref_low = x.lo and r.ref_high = x.hi;

insert into public.analyte_ranges (analyte_id, age_unit, age_min, age_max, sex, ref_low, ref_high)
select v.id, v.u, v.a, v.b, v.sex, v.lo::numeric, v.hi::numeric
  from (values
    ('hgb', 'd', 0, 3, null, '14.5', '22.5'),
    ('hgb', 'd', 4, 7, null, '13.5', '21.5'),
    ('hgb', 'd', 8, 14, null, '12.5', '20.5'),
    ('hgb', 'm', 0, 1, null, '10', '18'),
    ('hgb', 'm', 2, 2, null, '9', '14'),
    ('hgb', 'm', 3, 5, null, '9.5', '13.5'),
    ('hgb', 'm', 6, 23, null, '10.5', '13.5'),
    ('hgb', 'y', 1, 1, null, '10.5', '13.5'),
    ('hgb', 'y', 2, 5, null, '11.5', '13.5'),
    ('hgb', 'y', 6, 11, null, '11.5', '15.5'),
    ('hgb', 'y', 12, 17, 'm', '13', '16'),
    ('hgb', 'y', 12, 17, 'f', '12', '16'),
    ('hct', 'd', 0, 3, null, '45', '67'),
    ('hct', 'd', 4, 7, null, '42', '66'),
    ('hct', 'd', 8, 14, null, '39', '63'),
    ('hct', 'm', 0, 1, null, '31', '55'),
    ('hct', 'm', 2, 2, null, '28', '42'),
    ('hct', 'm', 3, 5, null, '29', '41'),
    ('hct', 'm', 6, 23, null, '33', '39'),
    ('hct', 'y', 1, 1, null, '33', '39'),
    ('hct', 'y', 2, 5, null, '34', '40'),
    ('hct', 'y', 6, 11, null, '35', '45'),
    ('hct', 'y', 12, 17, 'm', '37', '49'),
    ('hct', 'y', 12, 17, 'f', '36', '46'),
    ('rbc', 'd', 0, 3, null, '4', '6.6'),
    ('rbc', 'd', 4, 7, null, '3.9', '6.3'),
    ('rbc', 'd', 8, 14, null, '3.6', '6.2'),
    ('rbc', 'm', 0, 1, null, '3', '5.4'),
    ('rbc', 'm', 2, 2, null, '2.7', '4.9'),
    ('rbc', 'm', 3, 5, null, '3.1', '4.5'),
    ('rbc', 'm', 6, 23, null, '3.7', '5.3'),
    ('rbc', 'y', 1, 1, null, '3.7', '5.3'),
    ('rbc', 'y', 2, 5, null, '3.9', '5.3'),
    ('rbc', 'y', 6, 11, null, '4', '5.2'),
    ('rbc', 'y', 12, 17, 'm', '4.5', '5.3'),
    ('rbc', 'y', 12, 17, 'f', '4.1', '5.1'),
    ('mcv', 'd', 0, 3, null, '95', '121'),
    ('mcv', 'd', 4, 7, null, '88', '126'),
    ('mcv', 'd', 8, 14, null, '86', '124'),
    ('mcv', 'm', 0, 1, null, '85', '123'),
    ('mcv', 'm', 2, 2, null, '77', '115'),
    ('mcv', 'm', 3, 5, null, '74', '108'),
    ('mcv', 'm', 6, 23, null, '70', '86'),
    ('mcv', 'y', 1, 1, null, '70', '86'),
    ('mcv', 'y', 2, 5, null, '75', '87'),
    ('mcv', 'y', 6, 11, null, '77', '95'),
    ('mcv', 'y', 12, 17, 'm', '78', '98'),
    ('mcv', 'y', 12, 17, 'f', '78', '102'),
    ('mch', 'd', 0, 3, null, '31', '37'),
    ('mch', 'd', 4, 14, null, '28', '40'),
    ('mch', 'm', 0, 1, null, '28', '40'),
    ('mch', 'm', 2, 2, null, '26', '34'),
    ('mch', 'm', 3, 5, null, '25', '35'),
    ('mch', 'm', 6, 23, null, '23', '31'),
    ('mch', 'y', 1, 1, null, '23', '31'),
    ('mch', 'y', 2, 5, null, '24', '30'),
    ('mch', 'y', 6, 11, null, '25', '33'),
    ('mch', 'y', 12, 17, null, '25', '35'),
    ('mchc', 'd', 0, 3, null, '29', '37'),
    ('mchc', 'd', 4, 14, null, '28', '38'),
    ('mchc', 'm', 0, 2, null, '29', '37'),
    ('mchc', 'm', 3, 23, null, '30', '36'),
    ('mchc', 'y', 1, 1, null, '30', '36'),
    ('mchc', 'y', 2, 17, null, '31', '37'),
    ('wbc', 'd', 0, 1, null, '9', '34'),
    ('wbc', 'd', 2, 7, null, '5', '21'),
    ('wbc', 'm', 0, 1, null, '5', '19.5'),
    ('wbc', 'm', 2, 23, null, '6', '17.5'),
    ('wbc', 'y', 1, 3, null, '6', '17'),
    ('wbc', 'y', 4, 5, null, '5.5', '15.5'),
    ('wbc', 'y', 6, 7, null, '5', '14.5'),
    ('wbc', 'y', 8, 15, null, '4.5', '13.5'),
    ('wbc', 'y', 16, 17, null, '4.5', '13'),
    ('neut', 'd', 0, 3, null, '45', '85'),
    ('neut', 'd', 4, 29, null, '25', '60'),
    ('neut', 'm', 1, 23, null, '15', '50'),
    ('neut', 'y', 1, 1, null, '15', '50'),
    ('neut', 'y', 2, 5, null, '25', '60'),
    ('neut', 'y', 6, 11, null, '35', '70'),
    ('lymph', 'd', 0, 3, null, '15', '40'),
    ('lymph', 'd', 4, 29, null, '30', '65'),
    ('lymph', 'm', 1, 23, null, '40', '75'),
    ('lymph', 'y', 1, 1, null, '40', '75'),
    ('lymph', 'y', 2, 5, null, '30', '65'),
    ('lymph', 'y', 6, 11, null, '25', '55'),
    ('hbf', 'd', 0, 2, null, '63', '92'),
    ('hbf', 'd', 3, 14, null, '65', '88'),
    ('hbf', 'd', 15, 41, null, '55', '85'),
    ('hbf', 'd', 42, 83, null, '31', '75'),
    ('hbf', 'm', 2, 5, null, null, '59'),
    ('hbf', 'm', 6, 11, null, null, '9'),
    ('hbf', 'y', 1, 1, null, null, '2'),
    ('hba2', 'm', 0, 11, null, null, '3.5'),
    ('esr', 'm', 0, 11, null, '0', '10'),
    ('esr', 'y', 1, 17, null, '0', '10'),
    ('esr', 'y', 51, 120, 'm', '0', '20'),
    ('esr', 'y', 51, 120, 'f', '0', '30'),
    ('aptt', 'd', 0, 3, null, '31', '54.5'),
    ('aptt', 'd', 4, 29, null, '25', '60'),
    ('aptt', 'd', 30, 89, null, '32', '55'),
    ('aptt', 'm', 2, 5, null, '28', '50'),
    ('aptt', 'm', 6, 11, null, '28', '43'),
    ('pt', 'd', 0, 29, null, '10', '16'),
    ('inr', 'd', 0, 29, null, null, '1.6'),
    ('creat', 'd', 0, 29, null, '0.3', '1'),
    ('creat', 'm', 1, 11, null, '0.2', '0.4'),
    ('creat', 'y', 1, 11, null, '0.3', '0.7'),
    ('creat', 'y', 12, 17, null, '0.5', '1'),
    ('urea', 'd', 0, 29, null, '8', '26'),
    ('urea', 'm', 1, 11, null, '11', '39'),
    ('urea', 'y', 1, 17, null, '11', '39'),
    ('uric', 'm', 0, 11, null, '2.4', '6.4'),
    ('uric', 'y', 1, 1, null, '2.4', '6.4'),
    ('uric', 'y', 2, 11, null, '2.4', '5.9'),
    ('uric', 'y', 12, 13, null, '2.4', '6.4'),
    ('alt', 'm', 0, 11, null, null, '51'),
    ('alt', 'y', 1, 11, null, null, '30'),
    ('ast', 'd', 0, 14, null, null, '162'),
    ('ast', 'm', 0, 11, null, null, '67'),
    ('ast', 'y', 1, 6, null, null, '44'),
    ('ast', 'y', 7, 11, null, null, '40'),
    ('alp', 'd', 0, 14, null, '83', '248'),
    ('alp', 'm', 0, 11, null, '122', '469'),
    ('alp', 'y', 1, 9, null, '142', '335'),
    ('alp', 'y', 10, 12, null, '129', '417'),
    ('alp', 'y', 13, 14, 'm', '116', '468'),
    ('alp', 'y', 13, 14, 'f', '57', '254'),
    ('alp', 'y', 15, 16, 'm', '82', '331'),
    ('alp', 'y', 15, 16, 'f', '50', '117'),
    ('alp', 'y', 17, 18, 'm', '55', '149'),
    ('alp', 'y', 17, 18, 'f', '45', '87'),
    ('ggt', 'm', 0, 11, null, null, '178'),
    ('ggt', 'y', 1, 6, null, null, '21'),
    ('ggt', 'y', 7, 12, null, null, '24'),
    ('alb', 'd', 0, 14, null, '2.8', '4.5'),
    ('alb', 'm', 0, 11, null, '2.8', '4.7'),
    ('alb', 'y', 1, 17, null, '3.8', '5.2'),
    ('tp', 'd', 0, 29, null, '4.6', '7'),
    ('tp', 'm', 1, 11, null, '5.1', '7.3'),
    ('tp', 'y', 1, 2, null, '5.6', '7.5'),
    ('tp', 'y', 3, 17, null, '6', '8'),
    ('ca', 'd', 0, 9, null, '7.6', '10.4'),
    ('ca', 'm', 0, 23, null, '9', '11'),
    ('ca', 'y', 1, 1, null, '9', '11'),
    ('ca', 'y', 2, 11, null, '8.8', '10.8'),
    ('phos', 'd', 0, 5, null, '4.8', '8.2'),
    ('phos', 'm', 0, 23, null, '3.8', '6.5'),
    ('phos', 'y', 1, 3, null, '3.8', '6.5'),
    ('phos', 'y', 4, 11, null, '3.7', '5.6'),
    ('phos', 'y', 12, 15, null, '2.9', '5.4'),
    ('phos', 'y', 16, 19, null, '2.7', '4.7'),
    ('k', 'd', 0, 29, null, '3.7', '5.9'),
    ('k', 'm', 1, 11, null, '4.1', '5.3'),
    ('na', 'd', 0, 29, null, '133', '146'),
    ('cl', 'd', 0, 29, null, '97', '110'),
    ('hco3', 'd', 0, 29, null, '17', '24'),
    ('hco3', 'm', 1, 23, null, '16', '24'),
    ('hco3', 'y', 1, 1, null, '16', '24'),
    ('fbs', 'd', 0, 1, null, '40', '60'),
    ('fbs', 'd', 2, 29, null, '50', '90'),
    ('fbs', 'm', 1, 11, null, '60', '100'),
    ('fbs', 'y', 1, 17, null, '60', '100'),
    ('rbs', 'd', 0, 1, null, '40', '140'),
    ('rbs', 'd', 2, 29, null, '50', '140'),
    ('rbs', 'm', 1, 11, null, '60', '140'),
    ('rbs', 'y', 1, 17, null, '60', '140'),
    ('ldh', 'd', 0, 3, null, '290', '775'),
    ('ldh', 'd', 4, 10, null, '545', '2000'),
    ('ldh', 'm', 0, 23, null, '180', '430'),
    ('ldh', 'y', 1, 1, null, '180', '430'),
    ('ldh', 'y', 2, 11, null, '110', '295'),
    ('amylase', 'd', 0, 14, null, '3', '10'),
    ('amylase', 'd', 15, 90, null, '2', '22'),
    ('amylase', 'm', 0, 11, null, '3', '50'),
    ('amylase', 'y', 1, 17, null, '25', '101'),
    ('chol', 'y', 2, 17, null, null, '170'),
    ('ldl', 'y', 2, 17, null, null, '110'),
    ('nonhdl', 'y', 2, 17, null, null, '120'),
    ('tg', 'y', 1, 9, null, null, '75'),
    ('tg', 'y', 10, 17, null, null, '90'),
    ('ferritin', 'd', 0, 29, null, '25', '200'),
    ('ferritin', 'm', 1, 1, null, '200', '600'),
    ('ferritin', 'm', 2, 5, null, '50', '200'),
    ('ferritin', 'm', 6, 23, null, '7', '140'),
    ('ferritin', 'y', 1, 15, null, '7', '140'),
    ('iron', 'd', 0, 29, null, '100', '250'),
    ('iron', 'm', 1, 11, null, '40', '100'),
    ('iron', 'y', 1, 11, null, '50', '120'),
    ('ige', 'm', 0, 11, null, null, '15'),
    ('ige', 'y', 1, 5, null, null, '60'),
    ('ige', 'y', 6, 9, null, null, '90'),
    ('ige', 'y', 10, 15, null, null, '200'),
    ('igg', 'd', 0, 29, null, '636', '1606'),
    ('igg', 'm', 1, 1, null, '251', '906'),
    ('igg', 'm', 2, 2, null, '206', '601'),
    ('igg', 'm', 3, 3, null, '176', '581'),
    ('igg', 'm', 4, 4, null, '196', '558'),
    ('igg', 'm', 5, 5, null, '172', '814'),
    ('igg', 'm', 6, 6, null, '215', '704'),
    ('igg', 'm', 7, 9, null, '217', '904'),
    ('igg', 'm', 10, 11, null, '294', '1069'),
    ('igg', 'y', 1, 1, null, '345', '1213'),
    ('igg', 'y', 2, 2, null, '424', '1051'),
    ('igg', 'y', 3, 3, null, '441', '1135'),
    ('igg', 'y', 4, 5, null, '463', '1236'),
    ('igg', 'y', 6, 8, null, '633', '1280'),
    ('igg', 'y', 9, 10, null, '608', '1572'),
    ('iga', 'd', 0, 29, null, '1', '4'),
    ('iga', 'm', 1, 1, null, '1', '53'),
    ('iga', 'm', 2, 2, null, '3', '47'),
    ('iga', 'm', 3, 3, null, '5', '46'),
    ('iga', 'm', 4, 4, null, '4', '73'),
    ('iga', 'm', 5, 5, null, '8', '84'),
    ('iga', 'm', 6, 6, null, '8', '68'),
    ('iga', 'm', 7, 9, null, '11', '90'),
    ('iga', 'm', 10, 11, null, '16', '84'),
    ('iga', 'y', 1, 1, null, '14', '106'),
    ('iga', 'y', 2, 2, null, '14', '123'),
    ('iga', 'y', 3, 3, null, '22', '159'),
    ('iga', 'y', 4, 5, null, '25', '154'),
    ('iga', 'y', 6, 8, null, '33', '202'),
    ('iga', 'y', 9, 10, null, '45', '236'),
    ('igm', 'd', 0, 29, null, '6', '25'),
    ('igm', 'm', 1, 1, null, '20', '87'),
    ('igm', 'm', 2, 2, null, '17', '105'),
    ('igm', 'm', 3, 3, null, '24', '89'),
    ('igm', 'm', 4, 4, null, '27', '101'),
    ('igm', 'm', 5, 5, null, '33', '108'),
    ('igm', 'm', 6, 6, null, '35', '102'),
    ('igm', 'm', 7, 9, null, '34', '126'),
    ('igm', 'm', 10, 11, null, '41', '149'),
    ('igm', 'y', 1, 1, null, '43', '173'),
    ('igm', 'y', 2, 2, null, '48', '168'),
    ('igm', 'y', 3, 3, null, '47', '200'),
    ('igm', 'y', 4, 5, null, '43', '196'),
    ('igm', 'y', 6, 8, null, '48', '207'),
    ('igm', 'y', 9, 10, null, '52', '242'),
    ('tsh', 'd', 0, 5, null, '0.7', '15.2'),
    ('tsh', 'm', 0, 2, null, '0.72', '11'),
    ('tsh', 'm', 3, 11, null, '0.73', '8.35'),
    ('tsh', 'y', 1, 6, null, '0.7', '5.97'),
    ('tsh', 'y', 7, 11, null, '0.6', '4.84'),
    ('tsh', 'y', 12, 17, null, '0.51', '4.3'),
    ('ft4', 'd', 0, 5, null, '0.86', '2.49'),
    ('ft4', 'm', 0, 2, null, '0.89', '2.2'),
    ('ft4', 'm', 3, 11, null, '0.92', '1.99'),
    ('ft4', 'y', 1, 6, null, '0.96', '1.77'),
    ('ft4', 'y', 7, 11, null, '0.97', '1.67'),
    ('ft3', 'd', 0, 5, null, '1.73', '6.3'),
    ('ft3', 'm', 0, 2, null, '1.95', '6.04'),
    ('ft3', 'm', 3, 11, null, '2.15', '5.83'),
    ('ft3', 'y', 1, 6, null, '2.41', '5.5'),
    ('ft3', 'y', 7, 11, null, '2.53', '5.22'),
    ('ft3', 'y', 12, 17, null, '2.56', '5.01'),
    ('t4', 'd', 0, 5, null, '5.04', '18.5'),
    ('t4', 'm', 0, 2, null, '5.41', '17'),
    ('t4', 'm', 3, 11, null, '5.67', '16'),
    ('t4', 'y', 1, 6, null, '5.95', '14.7'),
    ('t4', 'y', 7, 11, null, '5.99', '13.8'),
    ('t3', 'd', 0, 5, null, '0.73', '2.88'),
    ('t3', 'm', 0, 2, null, '0.8', '2.75'),
    ('t3', 'm', 3, 11, null, '0.86', '2.65'),
    ('t3', 'y', 1, 6, null, '0.92', '2.48'),
    ('t3', 'y', 7, 11, null, '0.93', '2.31'),
    ('t3', 'y', 12, 17, null, '0.91', '2.18'),
    ('testo', 'm', 0, 5, null, null, null),
    ('testo', 'm', 6, 11, null, null, '20'),
    ('testo', 'y', 1, 9, null, null, '20'),
    ('testo', 'y', 10, 11, 'm', null, '130'),
    ('testo', 'y', 10, 11, 'f', null, '44'),
    ('testo', 'y', 12, 13, 'm', null, '800'),
    ('testo', 'y', 12, 16, 'f', null, '75'),
    ('testo', 'y', 14, 14, 'm', null, '1200'),
    ('testo', 'y', 15, 16, 'm', '100', '1200'),
    ('afp', 'm', 0, 7, null, null, null),
    ('psa', 'y', 0, 49, 'm', null, '2.5'),
    ('psa', 'y', 50, 59, 'm', null, '3.5'),
    ('psa', 'y', 60, 69, 'm', null, '4.5'),
    ('psa', 'y', 70, 120, 'm', null, '6.5'),
    ('bnp', 'y', 75, 120, null, null, '450')
  ) as v(id, u, a, b, sex, lo, hi)
 where exists (select 1 from public.analytes a where a.id = v.id)
   and not exists (select 1 from public.analyte_ranges r where r.analyte_id = v.id);

-- 7) المجموعات الجاهزة (بأسعار التحاليل نفسها). اللي موجودة بنفس الاسم مش بتتكرر
insert into public.test_groups (kind, name, items, sort_order)
select v.kind, v.name, v.items::jsonb, v.n + coalesce((select max(sort_order) from public.test_groups), 0)
  from (values
    ('tg', 'أملاح الدم', '[{"key":"naonly","name":"Sodium – الصوديوم فقط","price":0},{"key":"konly","name":"Potassium – البوتاسيوم فقط","price":0},{"key":"cl","name":"Chloride – الكلوريد","price":0},{"key":"ca","name":"Calcium – الكالسيوم","price":0},{"key":"mg","name":"Magnesium – الماغنيسيوم","price":0},{"key":"phos","name":"Phosphorus – الفوسفور","price":0}]', 1),
    ('tg', 'سيولة', '[{"key":"pt","name":"PT/INR – زمن البروثرومبين وINR","price":0},{"key":"ptt","name":"aPTT – زمن الثرومبوبلاستين الجزئي","price":0},{"key":"fib","name":"Fibrinogen – الفيبرينوجين","price":0},{"key":"btct","name":"BT / CT – زمن النزيف والتجلط","price":0}]', 2),
    ('tg', 'إنزيمات القلب', '[{"key":"trop","name":"Troponin I – التروبونين","price":0},{"key":"ck","name":"CK (CPK) – إنزيم العضلات CPK","price":0},{"key":"ckmb","name":"CK-MB – إنزيم القلب CK-MB","price":0},{"key":"ldh","name":"LDH – إنزيم LDH","price":0}]', 3),
    ('tg', 'الحديد', '[{"key":"iron","name":"Iron/TIBC – الحديد وقدرة الارتباط","price":0},{"key":"ferritin","name":"Ferritin – مخزون الحديد (الفيريتين)","price":0},{"key":"transferrin","name":"Transferrin – الترانسفيرين ونسبة تشبعه","price":0}]', 4),
    ('tg', 'فيروسات الكبد', '[{"key":"havigm","name":"HAV IgM – فيروس إيه (الصفرا المعدية)","price":0},{"key":"hbsag","name":"HBsAg – فيروس بي","price":0},{"key":"hbsab","name":"Anti-HBs – مناعة فيروس بي (Anti-HBs)","price":0},{"key":"hbcab","name":"Anti-HBc – أجسام فيروس بي الأساسية (Anti-HBc)","price":0},{"key":"hcv","name":"HCV Ab – فيروس سي","price":0}]', 5),
    ('tg', 'حمى وروماتيزم', '[{"key":"widal","name":"Widal – التيفويد (فيدال)","price":0},{"key":"brucella","name":"Brucella – الحمى المالطية","price":0},{"key":"crp","name":"CRP – بروتين الالتهاب CRP","price":0},{"key":"asot","name":"ASOT – أجسام مضادة للسبحية ASOT","price":0},{"key":"rf","name":"RF – عامل الروماتويد","price":0}]', 6),
    ('tg', 'TORCH للحمل', '[{"key":"toxo","name":"Toxo IgG/IgM – التوكسوبلازما","price":0},{"key":"rubella","name":"Rubella IgG/IgM – الحصبة الألماني","price":0},{"key":"cmv","name":"CMV IgG/IgM – الفيروس المضخم للخلايا CMV","price":0},{"key":"hsv","name":"HSV 1/2 – فيروس الهربس ١ و٢","price":0}]', 7),
    ('tg', 'هرمونات الخصوبة', '[{"key":"fsh","name":"FSH – الهرمون المنشط للحويصلات FSH","price":0},{"key":"lh","name":"LH – الهرمون المنشط للجسم الأصفر LH","price":0},{"key":"prl","name":"Prolactin – هرمون الحليب (البرولاكتين)","price":0},{"key":"e2","name":"E2 – الإستراديول","price":0},{"key":"prog","name":"Progesterone – البروجستيرون","price":0},{"key":"testo","name":"Testosterone – التستوستيرون","price":0},{"key":"amh","name":"AMH – هرمون مخزون المبيض AMH","price":0}]', 8),
    ('tg', 'هرمونات الغدة الكظرية', '[{"key":"acth","name":"ACTH – هرمون ACTH","price":0},{"key":"cortisol","name":"Cortisol – الكورتيزول","price":0},{"key":"aldo","name":"Aldosterone – الألدوستيرون","price":0},{"key":"renin","name":"Renin – الرينين","price":0}]', 9),
    ('tg', 'دلالات الأورام', '[{"key":"cea","name":"CEA – دلالة الأورام CEA","price":0},{"key":"afp","name":"AFP – دلالة الكبد AFP","price":0},{"key":"psa","name":"PSA – دلالة البروستاتا PSA الكلي","price":0},{"key":"ca125","name":"CA-125 – دلالة المبيض CA-125","price":0},{"key":"ca153","name":"CA 15-3 – دلالة الثدي CA 15-3","price":0},{"key":"ca199","name":"CA 19-9 – دلالة البنكرياس CA 19-9","price":0}]', 10),
    ('tg', 'أمراض المناعة', '[{"key":"ana","name":"ANA – الأجسام المضادة للنواة ANA","price":0},{"key":"dsdna","name":"Anti-dsDNA – أجسام Anti-dsDNA","price":0},{"key":"ccp","name":"Anti-CCP – أجسام Anti-CCP","price":0},{"key":"anca","name":"ANCA – أجسام ANCA","price":0}]', 11),
    ('tg', 'فيتامينات', '[{"key":"vitd","name":"Vit D – فيتامين د","price":0},{"key":"b12","name":"Vit B12 – فيتامين ب١٢","price":0},{"key":"folate","name":"Folate – حمض الفوليك","price":0}]', 12),
    ('tg', 'مخدرات', '[{"key":"ucannabis","name":"Cannabis (THC) – الحشيش والبانجو","price":0},{"key":"uopiates","name":"Opiates – الأفيونات (مورفين وهيروين)","price":0},{"key":"ucocaine","name":"Cocaine – الكوكايين","price":0},{"key":"uamphet","name":"Amphetamines – الأمفيتامينات","price":0},{"key":"tramadol","name":"Tramadol – الترامادول","price":0}]', 13),
    ('cg', 'Checkup شامل', '[{"key":"cbc","name":"CBC – صورة دم كاملة","price":0},{"key":"urine","name":"Urine – تحليل بول كامل","price":0},{"key":"stool","name":"Stool – تحليل براز كامل","price":0},{"key":"fbs","name":"FBS – سكر صائم","price":0},{"key":"alt","name":"ALT – إنزيم الكبد ALT","price":0},{"key":"ast","name":"AST – إنزيم الكبد AST","price":0},{"key":"bili","name":"Bilirubin – الصفرا (كلية ومباشرة)","price":0},{"key":"alb","name":"Albumin – الألبومين","price":0},{"key":"creat","name":"Creatinine – الكرياتينين","price":0},{"key":"urea","name":"Urea – اليوريا","price":0},{"key":"uric","name":"Uric acid – حمض اليوريك","price":0},{"key":"chol","name":"Cholesterol – الكوليسترول الكلي","price":0},{"key":"tg","name":"TG – الدهون الثلاثية","price":0},{"key":"hbsag","name":"HBsAg – فيروس بي","price":0},{"key":"hcv","name":"HCV Ab – فيروس سي","price":0}]', 14)
  ) as v(kind, name, items, n)
 where not exists (select 1 from public.test_groups g where trim(g.name) = v.name);

notify pgrst, 'reload schema';
