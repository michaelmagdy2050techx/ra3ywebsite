-- 036: لقب المريض، والتعليقات الجاهزة على التقرير. لازم 035 يتشغل قبله.
-- آمن لو اتشغل أكتر من مرة.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'patients' and column_name = 'birth_date') then
    raise exception 'شغّل ملف 035 الأول، وبعدها الملف ده.';
  end if;
end $$;

alter table public.patients add column if not exists title text;
alter table public.patients drop constraint if exists patients_title_check;
alter table public.patients add constraint patients_title_check check (title is null or length(title) between 1 and 20);

-- التسجيل بياخد اللقب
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
    insert into public.patients (patient_no, full_name, phone, sex, birth_year, birth_date, title, address)
    values (pno, trim(p_patient->>'full_name'), p_patient->>'phone',
            nullif(p_patient->>'sex', ''), nullif(p_patient->>'birth_year', '')::int, nullif(p_patient->>'birth_date', '')::date, nullif(trim(p_patient->>'title'), ''),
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

-- التقرير فيه اللقب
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
    'patient', jsonb_build_object('name', p.full_name, 'title', p.title, 'patient_no', p.patient_no, 'sex', p.sex, 'birth_year', p.birth_year,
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

-- تعديلات المدير على التعليقات. القايمة الأساسية جوه السيستم (js/comments.js)
create table if not exists public.comment_templates (
  key         text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
  title       text not null check (length(trim(title)) > 1),
  tests       text[] not null default '{}',
  ar          text not null default '' check (length(ar) <= 1000),
  en          text not null default '' check (length(en) <= 1000),
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);
alter table public.comment_templates enable row level security;
drop policy if exists ct_read  on public.comment_templates;
drop policy if exists ct_admin on public.comment_templates;
create policy ct_read  on public.comment_templates for select to authenticated using (public.is_staff());
create policy ct_admin on public.comment_templates for all    to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.comment_templates from anon;
grant select, insert, update, delete on public.comment_templates to authenticated, service_role;

notify pgrst, 'reload schema';
