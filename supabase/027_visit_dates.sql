-- =====================================================================
-- 027: تواريخ الزيارة بالترتيب
--   sample_at  تاريخ استلام العينة   (الافتراضي: وقت التسجيل)
--   print_at   تاريخ الطباعة         (بيتحسب من التحاليل)
--   due_at     تاريخ استلام النتيجة  (موجود من 025)
-- Safe to run more than once.
-- =====================================================================

alter table public.orders add column if not exists sample_at timestamptz;
alter table public.orders add column if not exists print_at  timestamptz;
update public.orders set sample_at = created_at where sample_at is null;
alter table public.orders alter column sample_at set default now();
alter table public.orders alter column sample_at set not null;
create index if not exists orders_print_idx on public.orders (print_at) where status in ('registered', 'ready');

-- ---------------------------------------------------------------------
-- register_visit with the three dates
-- ---------------------------------------------------------------------
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb);
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz);
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text);
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text, timestamptz, timestamptz);

create function public.register_visit(
  p_patient_id uuid, p_patient jsonb, p_doctor_id uuid,
  p_discount numeric, p_paid numeric, p_notes text, p_tests jsonb,
  p_clinical jsonb default '{}'::jsonb, p_due_at timestamptz default null,
  p_account_type text default 'individual', p_account_name text default null,
  p_sample_at timestamptz default null, p_print_at timestamptz default null)
returns table (order_id uuid, order_code text)
language plpgsql security invoker set search_path = public as $$
declare pid uuid := p_patient_id; oid uuid; c text;
        acc text := coalesce(nullif(p_account_type, ''), 'individual');
        smp timestamptz := coalesce(p_sample_at, now());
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
    insert into public.patients (full_name, phone, sex, birth_year)
    values (trim(p_patient->>'full_name'), p_patient->>'phone',
            nullif(p_patient->>'sex', ''), nullif(p_patient->>'birth_year', '')::int)
    returning id into pid;
  end if;
  insert into public.orders (patient_id, doctor_id, discount, paid, notes, clinical,
                             sample_at, print_at, due_at, account_type, account_name)
  values (pid, p_doctor_id,
          case when acc = 'free' then 0 else coalesce(p_discount, 0) end,
          case when acc = 'free' then 0 else coalesce(p_paid, 0) end,
          nullif(trim(p_notes), ''),
          case when jsonb_typeof(p_clinical) = 'object' then p_clinical else '{}'::jsonb end,
          smp, p_print_at, p_due_at,
          acc, case when acc in ('lab', 'contract') then trim(p_account_name) end)
  returning id, code into oid, c;
  insert into public.order_tests (order_id, test_key, name, price)
  select oid, nullif(t->>'key', ''), t->>'name', coalesce((t->>'price')::numeric, 0)
    from jsonb_array_elements(p_tests) t;
  if acc = 'free' then
    update public.orders set discount = total where id = oid;
  end if;
  return query select oid, c;
end $$;

revoke all on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text, timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
