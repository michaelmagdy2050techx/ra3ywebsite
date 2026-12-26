-- =====================================================================
-- 026: كود ثابت لكل مريض، نوع الحساب، لقب الدكتور، وأسعار وأنواع المجموعات
--   * patients.patient_no   رقم ملف ثابت لكل مريض (بيبدأ من 1001)
--   * orders.account_type   individual | lab | contract | free  (+ account_name)
--   * doctors.title         dr (د.) | prof (أ.د.)
--   * test_prices           TM: سعر كل تحليل فردي
--   * test_groups.kind      tg: مجموعات التحاليل الأساسية  |  cg: مجموعات خاصة (باقات)
-- Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Patient ID
-- ---------------------------------------------------------------------
create sequence if not exists public.patient_no_seq start 1001;
alter table public.patients add column if not exists patient_no bigint;

-- Number existing patients by registration order, once.
do $$
declare r record;
begin
  for r in select id from public.patients where patient_no is null order by created_at, id loop
    update public.patients set patient_no = nextval('public.patient_no_seq') where id = r.id;
  end loop;
end $$;

alter table public.patients alter column patient_no set default nextval('public.patient_no_seq');
alter table public.patients alter column patient_no set not null;
create unique index if not exists patients_no_idx on public.patients (patient_no);
grant usage on sequence public.patient_no_seq to authenticated, service_role;

create or replace function public.tg_patient_no_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.patient_no is distinct from old.patient_no and auth.uid() is not null then
    raise exception 'كود المريض ثابت ومينفعش يتغير' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists patients_no_guard on public.patients;
create trigger patients_no_guard before update on public.patients
for each row execute function public.tg_patient_no_guard();

-- ---------------------------------------------------------------------
-- 2) Account type per visit
-- ---------------------------------------------------------------------
alter table public.orders add column if not exists account_type text not null default 'individual';
alter table public.orders add column if not exists account_name text;
alter table public.orders drop constraint if exists orders_account_type_chk;
alter table public.orders add constraint orders_account_type_chk
  check (account_type in ('individual', 'lab', 'contract', 'free'));

-- ---------------------------------------------------------------------
-- 3) Doctor title
-- ---------------------------------------------------------------------
alter table public.doctors add column if not exists title text not null default 'dr';
alter table public.doctors drop constraint if exists doctors_title_chk;
alter table public.doctors add constraint doctors_title_chk check (title in ('dr', 'prof'));
-- دكاترة مكتوب في اسمهم «أ.د.» من قبل كده
update public.doctors set title = 'prof'
 where title = 'dr' and (name ~ '^\s*[أا]\s*\.\s*د' or name ~ '^\s*[أا]د\.' or name ~ '^\s*[أا]ستاذ\s+دكتور');

-- ---------------------------------------------------------------------
-- 4) TM: price of each single test
-- ---------------------------------------------------------------------
create table if not exists public.test_prices (
  test_key   text primary key,
  price      numeric(10,2) not null default 0 check (price >= 0),
  updated_at timestamptz not null default now()
);
alter table public.test_prices enable row level security;
drop policy if exists prices_read on public.test_prices;
drop policy if exists prices_admin on public.test_prices;
create policy prices_read  on public.test_prices for select to authenticated using (public.is_staff());
create policy prices_admin on public.test_prices for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.test_prices from anon;
grant select, insert, update, delete on public.test_prices to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 5) TG / CG
--   tg items: [{key, name, price}]                    single tests only
--   cg items: [{key, name, price}] or [{group: <tg id>, name}]   tests and TG groups
-- ---------------------------------------------------------------------
alter table public.test_groups add column if not exists kind text not null default 'cg';
alter table public.test_groups drop constraint if exists test_groups_kind_chk;
alter table public.test_groups add constraint test_groups_kind_chk check (kind in ('tg', 'cg'));
do $$
begin
  if not exists (select 1 from public.test_groups where kind = 'tg') then
    update public.test_groups set kind = 'tg'
     where name in ('وظائف كبد', 'وظائف كلى', 'دهون كاملة', 'غدة درقية', 'سكر');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 6) register_visit with the account type
-- ---------------------------------------------------------------------
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb);
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz);
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text);

create function public.register_visit(
  p_patient_id uuid, p_patient jsonb, p_doctor_id uuid,
  p_discount numeric, p_paid numeric, p_notes text, p_tests jsonb,
  p_clinical jsonb default '{}'::jsonb, p_due_at timestamptz default null,
  p_account_type text default 'individual', p_account_name text default null)
returns table (order_id uuid, order_code text)
language plpgsql security invoker set search_path = public as $$
declare pid uuid := p_patient_id; oid uuid; c text; acc text := coalesce(nullif(p_account_type, ''), 'individual');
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
  if pid is null then
    insert into public.patients (full_name, phone, sex, birth_year)
    values (trim(p_patient->>'full_name'), p_patient->>'phone',
            nullif(p_patient->>'sex', ''), nullif(p_patient->>'birth_year', '')::int)
    returning id into pid;
  end if;
  insert into public.orders (patient_id, doctor_id, discount, paid, notes, clinical, due_at, account_type, account_name)
  values (pid, p_doctor_id,
          case when acc = 'free' then 0 else coalesce(p_discount, 0) end,
          case when acc = 'free' then 0 else coalesce(p_paid, 0) end,
          nullif(trim(p_notes), ''),
          case when jsonb_typeof(p_clinical) = 'object' then p_clinical else '{}'::jsonb end, p_due_at,
          acc, case when acc in ('lab', 'contract') then trim(p_account_name) end)
  returning id, code into oid, c;
  insert into public.order_tests (order_id, test_key, name, price)
  select oid, nullif(t->>'key', ''), t->>'name', coalesce((t->>'price')::numeric, 0)
    from jsonb_array_elements(p_tests) t;
  -- مجاني: الخصم = الإجمالي، فالصافي صفر
  if acc = 'free' then
    update public.orders set discount = total where id = oid;
  end if;
  return query select oid, c;
end $$;

revoke all on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text) from public, anon;
grant execute on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text) to authenticated;
