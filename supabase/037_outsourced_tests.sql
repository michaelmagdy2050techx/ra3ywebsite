-- 037: التحليل اللي بيتعمل في معمل تاني مايخصمش المحاليل، والأنابيب والسرنجات بتتخصم عادي. لازم 036 يتشغل قبله.
-- آمن لو اتشغل أكتر من مرة.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'patients' and column_name = 'title') then
    raise exception 'شغّل الملف المجمّع 035_036 الأول، وبعدها الملف ده.';
  end if;
end $$;

alter table public.order_tests add column if not exists outsourced boolean not null default false;

-- التحاليل اللي دايمًا بتتعمل في معمل تاني (الاختيار الأول وقت التسجيل)
create table if not exists public.test_outsource (test_key text primary key);
alter table public.test_outsource enable row level security;
drop policy if exists to_read  on public.test_outsource;
drop policy if exists to_admin on public.test_outsource;
create policy to_read  on public.test_outsource for select to authenticated using (public.is_staff());
create policy to_admin on public.test_outsource for all    to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.test_outsource from anon;
grant select, insert, update, delete on public.test_outsource to authenticated, service_role;

-- كل خصم بقى مربوط بالتحليل نفسه عشان يرجع مظبوط
alter table public.inventory_moves add column if not exists order_test_id bigint;
create index if not exists inventory_moves_test_idx on public.inventory_moves (order_test_id) where order_test_id is not null;

-- نوع الصنف: محلول (reagent) أو مستهلك زي الأنابيب والسرنجات (supply).
-- أول مرة بس: بنخمّن النوع من الاسم، وبعدها المدير يعدّله من «المخزن».
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'inventory_items' and column_name = 'kind') then
    alter table public.inventory_items add column kind text not null default 'reagent' check (kind in ('reagent', 'supply'));
    update public.inventory_items set kind = 'supply'
     where name ~* '(أنبوب|انبوب|أنابيب|انابيب|سرنج|سرنجة|حقن|إبر|ابره|ابرة|قطن|شاش|جوانت|قفاز|بلاستر|لاصق|استيكر|كوب|علبة عينة|شريحة|شرائح|مسحة|tube|vacutainer|syringe|needle|butterfly|cannula|lancet|glove|cotton|gauze|plaster|sticker|label|\mcups?\M|container|swab|slide|edta)';
  end if;
end $$;

-- محلي: كل حاجة بتتخصم. في معمل تاني: المستهلكات بس بتتخصم، والمحاليل لأ.
create or replace function public.tg_test_consume() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.test_key is null then return null; end if;
  if tg_op = 'UPDATE' then
    -- الزيارات القديمة خصمها مش مربوط بالتحليل، فبنربطه الأول
    if not exists (select 1 from public.inventory_moves m where m.order_test_id = new.id) then
      update public.inventory_moves set order_test_id = new.id
       where id in (select distinct on (c.item_id) m.id
                      from public.test_consumption c
                      join public.inventory_moves m on m.item_id = c.item_id and m.order_id = new.order_id
                       and m.reason = 'use' and m.order_test_id is null and m.delta = -round(c.qty, 2)
                     where c.test_key = new.test_key order by c.item_id, m.id);
    end if;
    if new.outsourced then
      insert into public.inventory_moves (item_id, delta, reason, order_id, order_test_id, by_staff, note)
      select m.item_id, -sum(m.delta), 'use', new.order_id, new.id, auth.uid(), 'رجع: ' || new.name || ' في معمل تاني'
        from public.inventory_moves m join public.inventory_items i on i.id = m.item_id and i.kind = 'reagent'
       where m.order_test_id = new.id
       group by m.item_id having sum(m.delta) <> 0;
    end if;
  end if;
  -- اخصم اللي المفروض يتخصم ولسه ما اتخصمش
  insert into public.inventory_moves (item_id, delta, reason, order_id, order_test_id, by_staff)
  select c.item_id, -c.qty, 'use', new.order_id, new.id, auth.uid()
    from public.test_consumption c join public.inventory_items i on i.id = c.item_id and i.active
   where c.test_key = new.test_key and (not new.outsourced or i.kind = 'supply')
     and coalesce((select sum(m.delta) from public.inventory_moves m where m.order_test_id = new.id and m.item_id = c.item_id), 0) = 0;
  return null;
end $$;
drop trigger if exists order_tests_consume on public.order_tests;
create trigger order_tests_consume after insert on public.order_tests
for each row execute function public.tg_test_consume();
drop trigger if exists order_tests_outsource on public.order_tests;
create trigger order_tests_outsource after update of outsourced on public.order_tests
for each row when (old.outsourced is distinct from new.outsourced) execute function public.tg_test_consume();

-- التسجيل بياخد «في معمل تاني» لكل تحليل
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
  insert into public.order_tests (order_id, test_key, name, price, outsourced)
  select oid, nullif(t->>'key', ''), t->>'name', coalesce((t->>'price')::numeric, 0),
         coalesce((t->>'out')::boolean, exists (select 1 from public.test_outsource x where x.test_key = t->>'key'))
    from jsonb_array_elements(p_tests) t;
  if acc = 'free' then
    update public.orders set discount = total where id = oid;
  end if;
  return query select oid, c;
end $function$;

notify pgrst, 'reload schema';
