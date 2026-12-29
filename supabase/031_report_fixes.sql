-- 031: الاعتماد من غير ملف بقى بيتأكد إن كل تحليل في الزيارة ليه قيم.
-- التحاليل اللي نتيجتها كلام (زي HBsAg والبول والبراز) محتاجة ملف.
-- آمن لو اتشغل أكتر من مرة.

create or replace function public.tg_order_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.staff_role := public.my_role(); missing text;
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
    -- كل تحليل لازم يكون ليه قيم، أو يكون فيه ملف نتيجة مرفوع
    if new.result_path is null then
      select string_agg(t.name, '، ' order by t.id) into missing
        from public.order_tests t
       where t.order_id = new.id and not coalesce(t.not_drawn, false)
         and not exists (select 1 from public.result_values v join public.analytes a on a.id = v.analyte_id
                          where v.order_id = new.id and t.test_key = any(a.test_keys));
      if missing is not null then
        raise exception 'التحاليل دي ملهاش قيم: % — سجّل قيمها أو ارفع ملف النتيجة', missing using errcode = '23514';
      end if;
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
