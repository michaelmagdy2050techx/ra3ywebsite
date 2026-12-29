-- 032: النتايج المكتوبة (مش أرقام): Positive/Negative، البول، البراز، المزارع، فصيلة الدم...
-- كل تحليل في الزيارة ليه صف واحد فيه بنود النتيجة (rows) وملاحظة.
-- rows: [{"l": "البند", "v": "القيمة", "u": "الوحدة", "r": "الطبيعي", "a": true لو غير طبيعي}]
-- آمن لو اتشغل أكتر من مرة.

create table if not exists public.text_results (
  order_id   uuid not null references public.orders on delete cascade,
  test_key   text not null,
  rows       jsonb not null default '[]'::jsonb check (jsonb_typeof(rows) = 'array'),
  note       text,
  entered_by uuid references public.staff on delete set null,
  entered_at timestamptz not null default now(),
  primary key (order_id, test_key)
);

create or replace function public.tg_text_result() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.staff_role := public.my_role(); st text;
begin
  select status into st from public.orders where id = coalesce(new.order_id, old.order_id);
  if auth.uid() is not null then
    if r is null or r not in ('admin', 'tech') then
      raise exception 'إدخال النتايج مسموح للأخصائي أو المدير فقط' using errcode = '42501';
    end if;
    if st = 'cancelled' then
      raise exception 'الزيارة دي ملغية' using errcode = '42501';
    end if;
    if st = 'released' and r <> 'admin' then
      raise exception 'النتيجة اتعتمدت. التعديل بعد الاعتماد للمدير فقط' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.entered_by := coalesce(auth.uid(), new.entered_by);
  new.entered_at := now();
  return new;
end $$;
drop trigger if exists text_results_guard on public.text_results;
create trigger text_results_guard before insert or update or delete on public.text_results
for each row execute function public.tg_text_result();

alter table public.text_results enable row level security;
drop policy if exists tx_read on public.text_results;
drop policy if exists tx_write on public.text_results;
create policy tx_read  on public.text_results for select to authenticated using (public.is_staff());
create policy tx_write on public.text_results for all to authenticated
  using (public.my_role() in ('admin', 'tech')) with check (public.my_role() in ('admin', 'tech'));
grant select, insert, update, delete on public.text_results to authenticated, service_role;
revoke all on public.text_results from anon;

-- الاعتماد من غير ملف: كل تحليل لازم يكون ليه قيم أو نتيجة مكتوبة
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
                          where v.order_id = new.id and t.test_key = any(a.test_keys))
         and not exists (select 1 from public.text_results x where x.order_id = new.id and x.test_key = t.test_key);
      if missing is not null then
        raise exception 'التحاليل دي ملهاش نتيجة: % — سجّل قيمها أو نتيجتها المكتوبة، أو ارفع ملف النتيجة', missing using errcode = '23514';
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

-- التقرير بقى فيه النتايج المكتوبة كمان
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
