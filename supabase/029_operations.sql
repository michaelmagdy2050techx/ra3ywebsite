-- =====================================================================
-- 029: الفلوس والعينات والحجوزات والتعاقدات والمخزن
--   - طرق الدفع وسجل المدفوعات، والخزينة والمصروفات
--   - أكواد الخصم
--   - الوزن والطول والعنوان والروشتة، والزيارات المخفية
--   - استلام العينة لكل أنبوبة، و«لم تُسحب العينة» لكل تحليل
--   - الحجوزات والزيارات المنزلية
--   - جهات التعاقد والمعامل وقوايم الأسعار، والعروض
--   - المخزن واستهلاك التحاليل
--   - المعدلات الطبيعية حسب السن
-- Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Visit extras
-- ---------------------------------------------------------------------
alter table public.patients add column if not exists address text;
alter table public.orders add column if not exists weight numeric(5,1);
alter table public.orders add column if not exists height numeric(5,1);
alter table public.orders add column if not exists prescription_path text;
alter table public.orders add column if not exists hidden boolean not null default false;
alter table public.orders add column if not exists discount_code text;
alter table public.orders add column if not exists pay_method text not null default 'cash';
alter table public.orders drop constraint if exists orders_pay_method_chk;
alter table public.orders add constraint orders_pay_method_chk
  check (pay_method in ('cash', 'bank', 'instapay', 'card', 'wallet', 'cod', 'other'));
alter table public.order_tests add column if not exists not_drawn boolean not null default false;

-- ---------------------------------------------------------------------
-- 2) Payments: one row for every change of orders.paid
-- ---------------------------------------------------------------------
create table if not exists public.payments (
  id        bigint generated always as identity primary key,
  order_id  uuid not null references public.orders on delete cascade,
  amount    numeric(10,2) not null,
  method    text not null default 'cash',
  at        timestamptz not null default now(),
  by_staff  uuid default auth.uid() references public.staff on delete set null
);
create index if not exists payments_at_idx on public.payments (at);
create index if not exists payments_order_idx on public.payments (order_id);

create or replace function public.tg_order_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare d numeric := new.paid - case when tg_op = 'INSERT' then 0 else old.paid end;
begin
  if d <> 0 then
    insert into public.payments (order_id, amount, method, by_staff)
    values (new.id, d, coalesce(new.pay_method, 'cash'), auth.uid());
  end if;
  return null;
end $$;
drop trigger if exists orders_payment on public.orders;
create trigger orders_payment after insert or update of paid on public.orders
for each row execute function public.tg_order_payment();

-- Visits that already had money paid get one opening payment row.
insert into public.payments (order_id, amount, method, at, by_staff)
select o.id, o.paid, 'cash', o.created_at, o.created_by
  from public.orders o
 where o.paid > 0 and not exists (select 1 from public.payments p where p.order_id = o.id);

-- ---------------------------------------------------------------------
-- 3) Expenses (treasury)
-- ---------------------------------------------------------------------
create table if not exists public.expenses (
  id        bigint generated always as identity primary key,
  day       date not null default (now() at time zone 'Africa/Cairo')::date,
  category  text not null default 'other',
  amount    numeric(10,2) not null check (amount > 0),
  note      text,
  by_staff  uuid default auth.uid() references public.staff on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists expenses_day_idx on public.expenses (day);

-- ---------------------------------------------------------------------
-- 4) Discount codes
-- ---------------------------------------------------------------------
create table if not exists public.discount_codes (
  code        text primary key check (code ~ '^[A-Z0-9_-]{2,20}$'),
  kind        text not null default 'pct' check (kind in ('pct', 'amount')),
  value       numeric(10,2) not null check (value > 0),
  active      boolean not null default true,
  valid_until date,
  max_uses    int check (max_uses is null or max_uses > 0),
  uses        int not null default 0,
  note        text,
  created_at  timestamptz not null default now()
);

create or replace function public.tg_order_code_use() returns trigger
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  if new.discount_code is null then return new; end if;
  new.discount_code := upper(trim(new.discount_code));
  select * into c from public.discount_codes where code = new.discount_code;
  if c is null or not c.active or (c.valid_until is not null and c.valid_until < (now() at time zone 'Africa/Cairo')::date)
     or (c.max_uses is not null and c.uses >= c.max_uses) then
    raise exception 'كود الخصم ده مش صالح' using errcode = '23514';
  end if;
  update public.discount_codes set uses = uses + 1 where code = c.code;
  return new;
end $$;
drop trigger if exists orders_code_use on public.orders;
create trigger orders_code_use before insert on public.orders
for each row execute function public.tg_order_code_use();

-- ---------------------------------------------------------------------
-- 5) Samples received per tube
-- ---------------------------------------------------------------------
create table if not exists public.order_samples (
  order_id     uuid not null references public.orders on delete cascade,
  tube         text not null,
  received_at  timestamptz not null default now(),
  received_by  uuid default auth.uid() references public.staff on delete set null,
  primary key (order_id, tube)
);

-- ---------------------------------------------------------------------
-- 6) Bookings and home visits
-- ---------------------------------------------------------------------
create table if not exists public.bookings (
  id         bigint generated always as identity primary key,
  kind       text not null default 'lab' check (kind in ('lab', 'home')),
  full_name  text not null check (length(trim(full_name)) > 1),
  phone      text not null check (phone ~ '^01[0125][0-9]{8}$'),
  address    text,
  at         timestamptz not null,
  tests      text,
  notes      text,
  status     text not null default 'new' check (status in ('new', 'confirmed', 'done', 'cancelled')),
  assigned_to uuid references public.staff on delete set null,
  order_id   uuid references public.orders on delete set null,
  created_by uuid default auth.uid() references public.staff on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists bookings_at_idx on public.bookings (at);

-- ---------------------------------------------------------------------
-- 7) Price lists, partners (labs and contracts), offers
-- ---------------------------------------------------------------------
create table if not exists public.price_lists (
  id         bigint generated always as identity primary key,
  name       text not null unique,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.price_list_items (
  list_id  bigint not null references public.price_lists on delete cascade,
  test_key text not null,
  price    numeric(10,2) not null check (price >= 0),
  primary key (list_id, test_key)
);
create table if not exists public.partners (
  id            bigint generated always as identity primary key,
  kind          text not null check (kind in ('lab', 'contract')),
  name          text not null,
  phone         text,
  price_list_id bigint references public.price_lists on delete set null,
  terms         text not null default 'cash' check (terms in ('cash', 'credit')),
  notes         text,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (kind, name)
);
-- Partners already typed on visits
insert into public.partners (kind, name)
select distinct account_type, account_name from public.orders
 where account_type in ('lab', 'contract') and coalesce(trim(account_name), '') <> ''
on conflict (kind, name) do nothing;

-- Offers: a group can have a fixed price and an end date
alter table public.test_groups add column if not exists offer_price numeric(10,2) check (offer_price is null or offer_price >= 0);
alter table public.test_groups add column if not exists valid_until date;

-- ---------------------------------------------------------------------
-- 8) Inventory
-- ---------------------------------------------------------------------
create table if not exists public.inventory_items (
  id       bigint generated always as identity primary key,
  name     text not null unique,
  unit     text not null default 'قطعة',
  qty      numeric(12,2) not null default 0,
  min_qty  numeric(12,2) not null default 0,
  active   boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.inventory_moves (
  id        bigint generated always as identity primary key,
  item_id   bigint not null references public.inventory_items on delete cascade,
  delta     numeric(12,2) not null,
  reason    text not null default 'adjust' check (reason in ('in', 'use', 'adjust', 'waste')),
  order_id  uuid references public.orders on delete set null,
  note      text,
  at        timestamptz not null default now(),
  by_staff  uuid default auth.uid() references public.staff on delete set null
);
create index if not exists inventory_moves_item_idx on public.inventory_moves (item_id, at);
create table if not exists public.test_consumption (
  test_key text not null,
  item_id  bigint not null references public.inventory_items on delete cascade,
  qty      numeric(10,3) not null check (qty > 0),
  primary key (test_key, item_id)
);

create or replace function public.tg_inventory_move() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.inventory_items set qty = qty + new.delta where id = new.item_id;
  return null;
end $$;
drop trigger if exists inventory_moves_apply on public.inventory_moves;
create trigger inventory_moves_apply after insert on public.inventory_moves
for each row execute function public.tg_inventory_move();

-- Each registered test uses its items
create or replace function public.tg_test_consume() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.test_key is null then return null; end if;
  insert into public.inventory_moves (item_id, delta, reason, order_id, by_staff)
  select c.item_id, -c.qty, 'use', new.order_id, auth.uid()
    from public.test_consumption c join public.inventory_items i on i.id = c.item_id and i.active
   where c.test_key = new.test_key;
  return null;
end $$;
drop trigger if exists order_tests_consume on public.order_tests;
create trigger order_tests_consume after insert on public.order_tests
for each row execute function public.tg_test_consume();

-- ---------------------------------------------------------------------
-- 9) Normal ranges by age (and sex)
-- ---------------------------------------------------------------------
create table if not exists public.analyte_ranges (
  id         bigint generated always as identity primary key,
  analyte_id text not null references public.analytes on delete cascade,
  sex        text check (sex in ('m', 'f')),
  age_min    int not null default 0 check (age_min between 0 and 120),
  age_max    int not null default 120 check (age_max between 0 and 120),
  ref_low    numeric,
  ref_high   numeric,
  check (age_min <= age_max)
);
create index if not exists analyte_ranges_idx on public.analyte_ranges (analyte_id);

create or replace function public.tg_result_value() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.staff_role := public.my_role(); o record; a record; g record; age int;
begin
  select ord.status, pt.sex, pt.birth_year into o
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
    if o.birth_year is not null then
      age := extract(year from now())::int - o.birth_year;
      select * into g from public.analyte_ranges
       where analyte_id = new.analyte_id and age between age_min and age_max
         and (sex is null or sex = o.sex)
       order by (sex is null), (age_max - age_min) limit 1;
      if found then new.ref_low := g.ref_low; new.ref_high := g.ref_high; end if;
    end if;
  end if;
  new.entered_by := coalesce(auth.uid(), new.entered_by);
  new.entered_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 10) Timeline: log label and report prints from the app
-- ---------------------------------------------------------------------
create or replace function public.log_print(p_order uuid, p_what text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if p_what not in ('labels', 'receipt', 'report', 'envelope', 'quote') then
    raise exception 'نوع طباعة مش معروف' using errcode = '22023';
  end if;
  insert into public.audit_log (actor, action, order_id, details)
  values (auth.uid(), 'print.' || p_what, p_order, '{}'::jsonb);
end $$;
revoke all on function public.log_print(uuid, text) from public, anon;
grant execute on function public.log_print(uuid, text) to authenticated;

-- What happened to one visit, for the sample-tracking timeline (any staff)
create or replace function public.order_timeline(p_order uuid)
returns table (at timestamptz, action text, actor_name text, details jsonb)
language sql stable security definer set search_path = public as $$
  select l.at, l.action, s.full_name, l.details
    from public.audit_log l left join public.staff s on s.id = l.actor
   where public.is_staff() and l.order_id = p_order
   order by l.at
$$;
revoke all on function public.order_timeline(uuid) from public, anon;
grant execute on function public.order_timeline(uuid) to authenticated;

-- Log sample receipt too
create or replace function public.tg_sample_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (actor, action, order_id, details)
    values (auth.uid(), 'sample.receive', new.order_id, jsonb_build_object('tube', new.tube));
  else
    insert into public.audit_log (actor, action, order_id, details)
    values (auth.uid(), 'sample.unreceive', old.order_id, jsonb_build_object('tube', old.tube));
  end if;
  return null;
end $$;
drop trigger if exists order_samples_audit on public.order_samples;
create trigger order_samples_audit after insert or delete on public.order_samples
for each row execute function public.tg_sample_audit();

-- ---------------------------------------------------------------------
-- 11) register_visit + extras (weight, height, address, payment method, code)
-- ---------------------------------------------------------------------
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text, timestamptz, timestamptz);
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text, timestamptz, timestamptz, jsonb);

create function public.register_visit(
  p_patient_id uuid, p_patient jsonb, p_doctor_id uuid,
  p_discount numeric, p_paid numeric, p_notes text, p_tests jsonb,
  p_clinical jsonb default '{}'::jsonb, p_due_at timestamptz default null,
  p_account_type text default 'individual', p_account_name text default null,
  p_sample_at timestamptz default null, p_print_at timestamptz default null,
  p_extra jsonb default '{}'::jsonb)
returns table (order_id uuid, order_code text)
language plpgsql security invoker set search_path = public as $$
declare pid uuid := p_patient_id; oid uuid; c text;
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
    insert into public.patients (full_name, phone, sex, birth_year, address)
    values (trim(p_patient->>'full_name'), p_patient->>'phone',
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
end $$;

revoke all on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text, timestamptz, timestamptz, jsonb) from public, anon;
grant execute on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz, text, text, timestamptz, timestamptz, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 12) Prescription images (private)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('prescriptions', 'prescriptions', false)
on conflict (id) do nothing;
drop policy if exists rx_read on storage.objects;
drop policy if exists rx_upload on storage.objects;
drop policy if exists rx_delete on storage.objects;
create policy rx_read on storage.objects for select to authenticated
  using (bucket_id = 'prescriptions' and public.is_staff());
create policy rx_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'prescriptions' and public.is_staff());
create policy rx_delete on storage.objects for delete to authenticated
  using (bucket_id = 'prescriptions' and public.is_admin());

-- ---------------------------------------------------------------------
-- 13) Row level security
-- ---------------------------------------------------------------------
alter table public.payments         enable row level security;
alter table public.expenses         enable row level security;
alter table public.discount_codes   enable row level security;
alter table public.order_samples    enable row level security;
alter table public.bookings         enable row level security;
alter table public.price_lists      enable row level security;
alter table public.price_list_items enable row level security;
alter table public.partners         enable row level security;
alter table public.inventory_items  enable row level security;
alter table public.inventory_moves  enable row level security;
alter table public.test_consumption enable row level security;
alter table public.analyte_ranges   enable row level security;

do $$
declare t text;
begin
  -- staff read, admin everything
  foreach t in array array['discount_codes', 'price_lists', 'price_list_items', 'partners',
                           'inventory_items', 'test_consumption', 'analyte_ranges'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('drop policy if exists %1$s_admin on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (public.is_staff())', t);
    execute format('create policy %1$s_admin on public.%1$s for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
  -- staff read + add, admin change/delete
  foreach t in array array['expenses', 'inventory_moves', 'bookings', 'order_samples'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('drop policy if exists %1$s_insert on public.%1$s', t);
    execute format('drop policy if exists %1$s_admin on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (public.is_staff())', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (public.is_staff())', t);
    execute format('create policy %1$s_admin on public.%1$s for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- bookings: any staff can update status; samples: any staff can un-receive
drop policy if exists bookings_update on public.bookings;
create policy bookings_update on public.bookings for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists order_samples_delete on public.order_samples;
create policy order_samples_delete on public.order_samples for delete to authenticated using (public.is_staff());
-- payments: read only (written by the trigger)
drop policy if exists payments_read on public.payments;
create policy payments_read on public.payments for select to authenticated using (public.is_staff());
-- not_drawn on tests: any staff may flag (other columns stay guarded by set_test_status)
drop policy if exists tests_flag on public.order_tests;
create policy tests_flag on public.order_tests for update to authenticated using (public.is_staff()) with check (public.is_staff());

create or replace function public.tg_order_tests_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if current_setting('lab.status_rpc', true) = '1' then return new; end if;
  if (new.test_key, new.name, new.price, new.order_id, new.finished_at, new.verified_at, new.printed_at, new.delivered_at)
     is distinct from (old.test_key, old.name, old.price, old.order_id, old.finished_at, old.verified_at, old.printed_at, old.delivered_at) then
    raise exception 'مسموح تعدّل «لم تُسحب العينة» بس من هنا' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists order_tests_guard on public.order_tests;
create trigger order_tests_guard before update on public.order_tests
for each row execute function public.tg_order_tests_guard();

-- set_test_status runs as definer with the flag on
create or replace function public.set_test_status(p_order uuid, p_tests bigint[], p_step text, p_on boolean)
returns int
language plpgsql security definer set search_path = public as $$
declare r public.staff_role := public.my_role(); st text; n int;
begin
  if r is null then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if p_step not in ('finished', 'verified', 'printed', 'delivered') then
    raise exception 'خطوة مش معروفة' using errcode = '22023';
  end if;
  select status into st from public.orders where id = p_order;
  if st is null then raise exception 'الزيارة مش موجودة' using errcode = 'P0002'; end if;
  if st = 'cancelled' then raise exception 'الزيارة دي ملغية' using errcode = '42501'; end if;
  if p_step in ('finished', 'verified') and r not in ('admin', 'tech') then
    raise exception 'تعليم «خِلص» و«اتراجع» للأخصائي أو المدير فقط' using errcode = '42501';
  end if;
  if not p_on and st = 'released' and r <> 'admin' then
    raise exception 'شيل العلامة بعد اعتماد النتيجة للمدير فقط' using errcode = '42501';
  end if;
  perform set_config('lab.status_rpc', '1', true);
  if p_on and p_step = 'verified' then
    update public.order_tests set finished_at = coalesce(finished_at, now()), finished_by = coalesce(finished_by, auth.uid())
     where order_id = p_order and (p_tests is null or id = any(p_tests));
  end if;
  execute format(
    'update public.order_tests set %1$I_at = case when $3 then coalesce(%1$I_at, now()) else null end,
                                   %1$I_by = case when $3 then coalesce(%1$I_by, auth.uid()) else null end
      where order_id = $1 and ($2 is null or id = any($2))', p_step)
  using p_order, p_tests, p_on;
  get diagnostics n = row_count;
  if not p_on and p_step = 'finished' then
    update public.order_tests set verified_at = null, verified_by = null
     where order_id = p_order and (p_tests is null or id = any(p_tests));
  end if;
  perform set_config('lab.status_rpc', '', true);
  insert into public.audit_log (actor, action, order_id, details)
  values (auth.uid(), 'tests.' || p_step || case when p_on then '' else '.undo' end, p_order,
          jsonb_build_object('tests', coalesce(to_jsonb(p_tests), '"all"'::jsonb), 'count', n));
  return n;
end $$;
revoke all on function public.set_test_status(uuid, bigint[], text, boolean) from public, anon;
grant execute on function public.set_test_status(uuid, bigint[], text, boolean) to authenticated;

grant select, insert, update, delete on public.payments, public.expenses, public.discount_codes, public.order_samples,
  public.bookings, public.price_lists, public.price_list_items, public.partners, public.inventory_items,
  public.inventory_moves, public.test_consumption, public.analyte_ranges to authenticated, service_role;
revoke all on public.payments, public.expenses, public.discount_codes, public.order_samples,
  public.bookings, public.price_lists, public.price_list_items, public.partners, public.inventory_items,
  public.inventory_moves, public.test_consumption, public.analyte_ranges from anon;

notify pgrst, 'reload schema';
