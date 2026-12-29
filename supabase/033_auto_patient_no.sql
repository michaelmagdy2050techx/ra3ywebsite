-- 033: كود المريض بيطلع لوحده أول ما الموبايل يتكتب
--   * reserve_patient_no(): بيحجز الكود الجاي للمريض الجديد ويرجّعه للشاشة
--   * register_visit: بيسجّل المريض بالكود المحجوز ده (لو لسه مش مستخدم)
-- لو الزيارة ما اتحفظتش، الكود ده بيفضل مش مستخدم (رقم بيتنط) — عادي ومش بيأثر.

create or replace function public.reserve_patient_no() returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'غير مسموح' using errcode = '42501';
  end if;
  return nextval('public.patient_no_seq');
end $$;
revoke all on function public.reserve_patient_no() from public, anon;
grant execute on function public.reserve_patient_no() to authenticated;

-- اتأكد إن الكود ده اتطلع فعلاً من العدّاد (مش رقم متكتب بالإيد لقدّام)
create or replace function public.patient_no_issued(p bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select p is not null and p >= 1001 and p <= (select last_value from public.patient_no_seq)
$$;
revoke all on function public.patient_no_issued(bigint) from public, anon;
grant execute on function public.patient_no_issued(bigint) to authenticated;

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
    insert into public.patients (patient_no, full_name, phone, sex, birth_year, address)
    values (pno, trim(p_patient->>'full_name'), p_patient->>'phone',
            nullif(p_patient->>'sex', ''), nullif(p_patient->>'birth_year', '')::int,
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

notify pgrst, 'reload schema';
