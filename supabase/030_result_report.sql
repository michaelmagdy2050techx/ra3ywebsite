-- 030: تقرير النتيجة من القيم
--   * اعتماد النتيجة بقى ممكن من غير ملف لو القيم متسجلة
--   * تعليق على التقرير
--   * result_report: بيانات التقرير للمريض (بيستخدمها api/result بمفتاح السيرفر بس)
--   * staff_report: نفس البيانات للموظفين للمعاينة والطباعة
-- آمن لو اتشغل أكتر من مرة.

alter table public.orders add column if not exists report_comment text;

create or replace function public.tg_order_guard() returns trigger
language plpgsql security definer set search_path = public as $$

declare r public.staff_role := public.my_role();
begin
  -- service_role / SQL editor (no logged-in staff) is trusted.
  if auth.uid() is null then return new; end if;

  if new.code <> old.code or new.patient_id <> old.patient_id or new.created_at <> old.created_at
     or new.created_by is distinct from old.created_by then
    raise exception 'لا يمكن تعديل بيانات التسجيل الأساسية' using errcode = '42501';
  end if;

  if new.result_path is distinct from old.result_path then
    if r not in ('admin', 'tech') then
      raise exception 'رفع النتيجة مسموح للأخصائي أو المدير فقط' using errcode = '42501';
    end if;
    new.result_uploaded_by := auth.uid();
    new.result_uploaded_at := now();
    if new.result_path is not null and old.status = 'registered' then new.status := 'ready'; end if;
  end if;

  if new.status = 'released' and old.status <> 'released' then
    if r not in ('admin', 'tech') then
      raise exception 'اعتماد النتيجة مسموح للأخصائي أو المدير فقط' using errcode = '42501';
    end if;
    if new.result_path is null and not exists (select 1 from public.result_values v where v.order_id = new.id) then
      raise exception 'سجّل قيم النتيجة أو ارفع ملفها الأول' using errcode = '23514';
    end if;
    new.released_by := auth.uid();
    new.released_at := now();
    new.result_expires_at := coalesce(new.result_expires_at, now() + interval '30 days');
  end if;

  if new.status <> old.status and old.status = 'released' and r <> 'admin' then
    raise exception 'سحب نتيجة معتمدة مسموح للمدير فقط' using errcode = '42501';
  end if;

  if new.status = 'cancelled' and old.status <> 'cancelled' and r <> 'admin' then
    raise exception 'إلغاء الزيارة مسموح للمدير فقط' using errcode = '42501';
  end if;

  if (new.discount <> old.discount or new.doctor_id is distinct from old.doctor_id)
     and old.created_at < now() - interval '1 day' and r <> 'admin' then
    raise exception 'تعديل الخصم أو الدكتور بعد يوم من التسجيل مسموح للمدير فقط' using errcode = '42501';
  end if;
  return new;
end 
$$;

-- بيانات التقرير لزيارة واحدة (داخلية — مش متاحة لحد مباشرة)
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
    'patient', jsonb_build_object('name', p.full_name, 'patient_no', p.patient_no, 'sex', p.sex, 'birth_year', p.birth_year),
    'doctor', case when d.id is null then null else jsonb_build_object('name', d.name, 'title', d.title) end,
    'signer', case when s.id is null then null else jsonb_build_object('name', s.full_name, 'title', s.job_title_ar) end,
    'tests', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'test_key', t.test_key) order by t.id)
                         from public.order_tests t where t.order_id = o.id and not coalesce(t.not_drawn, false)), '[]'::jsonb),
    'values', coalesce((select jsonb_agg(jsonb_build_object(
                           'id', a.id, 'code', a.code, 'name_ar', a.name_ar, 'name_en', a.name_en, 'unit', a.unit,
                           'decimals', a.decimals, 'test_keys', a.test_keys, 'sort_order', a.sort_order,
                           'value', v.value, 'ref_low', v.ref_low, 'ref_high', v.ref_high) order by a.sort_order, a.id)
                         from public.result_values v join public.analytes a on a.id = v.analyte_id
                        where v.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  join public.patients p on p.id = o.patient_id
  left join public.doctors d on d.id = o.doctor_id
  left join public.staff s on s.id = o.released_by
  where o.id = p_order;
$$;
revoke all on function public.report_data(uuid) from public, anon, authenticated;

-- للمريض: بالكود، والنتيجة معتمدة بس (api/result بيتأكد من الموبايل والباقي قبلها)
create or replace function public.result_report(p_code text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select public.report_data(o.id) from public.orders o where o.code = p_code and o.status = 'released';
$$;
revoke all on function public.result_report(text) from public, anon, authenticated;
grant execute on function public.result_report(text) to service_role;

-- للموظفين: معاينة وطباعة أي زيارة
create or replace function public.staff_report(p_order uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'غير مسموح' using errcode = '42501';
  end if;
  return public.report_data(p_order);
end $$;
revoke all on function public.staff_report(uuid) from public, anon;
grant execute on function public.staff_report(uuid) to authenticated;
