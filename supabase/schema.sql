-- =====================================================================
--  معمل الراعي الصالح — قاعدة بيانات المعمل (Supabase)
--  Good Shepherd Lab — database schema
--
--  شغّل الملف ده مرة واحدة: Supabase ← SQL Editor ← New query ← الصق ← Run
--  Run once in the Supabase SQL editor. Safe to re-run only on an empty project.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1) الموظفين  Staff (one row per login)
-- ---------------------------------------------------------------------
create type public.staff_role as enum ('admin', 'reception', 'tech');

create table public.staff (
  id            uuid primary key references auth.users on delete cascade,
  full_name     text not null check (length(trim(full_name)) > 1),
  role          public.staff_role not null default 'reception',
  job_title_ar  text,
  job_title_en  text,
  bio_ar        text,
  bio_en        text,
  phone         text,
  photo_path    text,                 -- file in the public "staff-photos" bucket
  show_on_site  boolean not null default false,
  sort_order    int not null default 0,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

-- Helpers used by every security rule below.
create function public.my_role() returns public.staff_role
language sql stable security definer set search_path = public as $$
  select role from public.staff where id = auth.uid() and active
$$;
create function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() is not null
$$;
create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() = 'admin'
$$;

-- ---------------------------------------------------------------------
-- 2) الدكاترة ونسبهم  Referring doctors and their agreed percentage
-- ---------------------------------------------------------------------
create table public.doctors (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 1),
  specialty  text,
  phone      text,
  clinic     text,
  notes      text,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Kept in its own table so only the admin can ever read the percentage.
create table public.doctor_rates (
  doctor_id  uuid primary key references public.doctors on delete cascade,
  percent    numeric(5,2) not null default 0 check (percent between 0 and 100),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);

-- ---------------------------------------------------------------------
-- 3) المرضى والزيارات  Patients and visits
-- ---------------------------------------------------------------------
create table public.patients (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null check (length(trim(full_name)) > 1),
  phone       text not null check (phone ~ '^01[0125][0-9]{8}$'),
  sex         text check (sex in ('m', 'f')),
  birth_year  int check (birth_year between 1900 and 2100),
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);
create index patients_phone_idx on public.patients (phone);

-- 8-digit numeric code: easy to type on any phone keyboard.
create function public.new_order_code() returns text
language plpgsql volatile as $$
declare c text;
begin
  loop
    c := (10000000 + floor(random() * 90000000))::bigint::text;
    exit when not exists (select 1 from public.orders where code = c);
  end loop;
  return c;
end $$;

create table public.orders (
  id                 uuid primary key default gen_random_uuid(),
  code               text unique not null,
  patient_id         uuid not null references public.patients,
  doctor_id          uuid references public.doctors,
  total              numeric(10,2) not null default 0,
  discount           numeric(10,2) not null default 0 check (discount >= 0),
  net                numeric(10,2) generated always as (greatest(total - discount, 0)) stored,
  paid               numeric(10,2) not null default 0 check (paid >= 0),
  status             text not null default 'registered'
                     check (status in ('registered', 'ready', 'released', 'cancelled')),
  notes              text,
  result_path        text,
  result_uploaded_by uuid,
  result_uploaded_at timestamptz,
  released_by        uuid,
  released_at        timestamptz,
  result_expires_at  timestamptz,
  created_by         uuid default auth.uid(),
  created_at         timestamptz not null default now()
);
create index orders_created_idx on public.orders (created_at desc);
create index orders_doctor_idx on public.orders (doctor_id);

alter table public.orders alter column code set default public.new_order_code();

create table public.order_tests (
  id        bigint generated always as identity primary key,
  order_id  uuid not null references public.orders on delete cascade,
  test_key  text,                      -- id from js/tests-data.js, if picked from the list
  name      text not null,
  price     numeric(10,2) not null default 0 check (price >= 0)
);
create index order_tests_order_idx on public.order_tests (order_id);

-- ---------------------------------------------------------------------
-- 4) حساب نسب الدكاترة  Doctor commissions (admin only)
-- ---------------------------------------------------------------------
create table public.order_commissions (
  order_id   uuid primary key references public.orders on delete cascade,
  doctor_id  uuid not null references public.doctors,
  month      date not null,            -- first day of the month (Cairo time)
  base       numeric(10,2) not null,   -- visit net after discount
  percent    numeric(5,2) not null,    -- frozen when the visit was registered
  amount     numeric(10,2) not null
);
create index order_commissions_month_idx on public.order_commissions (month, doctor_id);

create table public.commission_payouts (
  id         bigint generated always as identity primary key,
  doctor_id  uuid not null references public.doctors,
  month      date not null,
  amount     numeric(10,2) not null check (amount >= 0),
  note       text,
  paid_at    timestamptz not null default now(),
  paid_by    uuid default auth.uid(),
  unique (doctor_id, month)
);

-- ---------------------------------------------------------------------
-- 5) سجل العمليات  Audit log (admin only)
-- ---------------------------------------------------------------------
create table public.audit_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  actor     uuid references public.staff on delete set null,
  action    text not null,
  order_id  uuid,
  details   jsonb
);
create index audit_log_at_idx on public.audit_log (at desc);

-- Failed result lookups, for rate limiting the public results page.
create table public.result_attempts (
  id    bigint generated always as identity primary key,
  at    timestamptz not null default now(),
  ip    text,
  code  text,
  ok    boolean not null
);
create index result_attempts_idx on public.result_attempts (at desc);

-- =====================================================================
-- Triggers
-- =====================================================================

-- Keep orders.total equal to the sum of its tests.
create function public.tg_order_total() returns trigger
language plpgsql security definer set search_path = public as $$
declare oid uuid := coalesce(new.order_id, old.order_id);
begin
  update public.orders
     set total = coalesce((select sum(price) from public.order_tests where order_id = oid), 0)
   where id = oid;
  return null;
end $$;
create trigger order_tests_total after insert or update or delete on public.order_tests
for each row execute function public.tg_order_total();

-- Guard who may change what on a visit, and stamp result events.
create function public.tg_order_guard() returns trigger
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
    if new.result_path is null then
      raise exception 'ارفع ملف النتيجة الأول' using errcode = '23514';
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
end $$;
create trigger orders_guard before update on public.orders
for each row execute function public.tg_order_guard();

-- Recompute the doctor's share whenever a visit's money, doctor or status changes.
-- The percentage is frozen at registration; changing a doctor's rate later
-- does not rewrite past visits. Changing the visit's doctor takes the new doctor's rate.
create function public.tg_order_commission() returns trigger
language plpgsql security definer set search_path = public as $$
declare pct numeric(5,2);
begin
  if new.doctor_id is null or new.status = 'cancelled' then
    delete from public.order_commissions where order_id = new.id;
    return null;
  end if;

  select percent into pct from public.order_commissions
   where order_id = new.id and doctor_id = new.doctor_id;
  if pct is null then
    select percent into pct from public.doctor_rates where doctor_id = new.doctor_id;
  end if;
  pct := coalesce(pct, 0);

  insert into public.order_commissions (order_id, doctor_id, month, base, percent, amount)
  values (new.id, new.doctor_id,
          date_trunc('month', new.created_at at time zone 'Africa/Cairo')::date,
          new.net, pct, round(new.net * pct / 100, 2))
  on conflict (order_id) do update
     set doctor_id = excluded.doctor_id, month = excluded.month, base = excluded.base,
         percent = excluded.percent, amount = excluded.amount;
  return null;
end $$;
create trigger orders_commission after insert or update of doctor_id, total, discount, status
on public.orders for each row execute function public.tg_order_commission();

-- Audit visits.
create function public.tg_order_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (actor, action, order_id, details)
    values (auth.uid(), 'order.create', new.id, jsonb_build_object('code', new.code, 'doctor_id', new.doctor_id));
  else
    if new.result_path is distinct from old.result_path then
      insert into public.audit_log (actor, action, order_id, details)
      values (auth.uid(), 'result.upload', new.id, jsonb_build_object('path', new.result_path));
    end if;
    if new.status <> old.status then
      insert into public.audit_log (actor, action, order_id, details)
      values (auth.uid(), 'order.status', new.id, jsonb_build_object('from', old.status, 'to', new.status));
    end if;
    if new.discount <> old.discount or new.doctor_id is distinct from old.doctor_id then
      insert into public.audit_log (actor, action, order_id, details)
      values (auth.uid(), 'order.money', new.id, jsonb_build_object(
        'discount', jsonb_build_array(old.discount, new.discount),
        'doctor_id', jsonb_build_array(old.doctor_id, new.doctor_id)));
    end if;
  end if;
  return null;
end $$;
create trigger orders_audit after insert or update on public.orders
for each row execute function public.tg_order_audit();

-- Audit rate changes.
create function public.tg_rate_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  insert into public.audit_log (actor, action, details)
  values (auth.uid(), 'doctor.rate', jsonb_build_object('doctor_id', new.doctor_id,
          'from', case when tg_op = 'UPDATE' then old.percent end, 'to', new.percent));
  return new;
end $$;
create trigger doctor_rates_audit before insert or update on public.doctor_rates
for each row execute function public.tg_rate_audit();

-- Staff may not promote themselves or switch themselves off.
create function public.tg_staff_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.id = auth.uid()
     and (new.role <> old.role or new.active <> old.active) then
    raise exception 'لا يمكنك تغيير دورك أو إيقاف حسابك بنفسك' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger staff_guard before update on public.staff
for each row execute function public.tg_staff_guard();

-- =====================================================================
-- Reports and public functions
-- =====================================================================

-- Monthly doctor statement. security_invoker: only the admin gets rows.
create view public.doctor_month_report with (security_invoker = true) as
select c.month,
       c.doctor_id,
       d.name                              as doctor_name,
       count(*)                            as visits,
       sum(c.base)                         as base_total,
       sum(c.amount)                       as commission,
       p.amount                            as paid_amount,
       p.paid_at
  from public.order_commissions c
  join public.doctors d on d.id = c.doctor_id
  left join public.commission_payouts p on p.doctor_id = c.doctor_id and p.month = c.month
 group by c.month, c.doctor_id, d.name, p.amount, p.paid_at;

-- Team members marked "show on site". Safe columns only.
create function public.public_team()
returns table (full_name text, job_title_ar text, job_title_en text,
               bio_ar text, bio_en text, photo_path text)
language sql stable security definer set search_path = public as $$
  select full_name, job_title_ar, job_title_en, bio_ar, bio_en, photo_path
    from public.staff where active and show_on_site
   order by sort_order, created_at
$$;

-- Register a visit in one step: new or existing patient + visit + tests.
-- Runs with the caller's own permissions, so all the rules below still apply.
create function public.register_visit(
  p_patient_id uuid, p_patient jsonb, p_doctor_id uuid,
  p_discount numeric, p_paid numeric, p_notes text, p_tests jsonb)
returns table (order_id uuid, order_code text)
language plpgsql security invoker set search_path = public as $$
declare pid uuid := p_patient_id; oid uuid; c text;
begin
  if not public.is_staff() then
    raise exception 'غير مسموح' using errcode = '42501';
  end if;
  if coalesce(jsonb_array_length(p_tests), 0) = 0 then
    raise exception 'اختار تحليل واحد على الأقل' using errcode = '23514';
  end if;
  if pid is null then
    insert into public.patients (full_name, phone, sex, birth_year)
    values (trim(p_patient->>'full_name'), p_patient->>'phone',
            nullif(p_patient->>'sex', ''), nullif(p_patient->>'birth_year', '')::int)
    returning id into pid;
  end if;
  insert into public.orders (patient_id, doctor_id, discount, paid, notes)
  values (pid, p_doctor_id, coalesce(p_discount, 0), coalesce(p_paid, 0), nullif(trim(p_notes), ''))
  returning id, code into oid, c;
  insert into public.order_tests (order_id, test_key, name, price)
  select oid, nullif(t->>'key', ''), t->>'name', coalesce((t->>'price')::numeric, 0)
    from jsonb_array_elements(p_tests) t;
  return query select oid, c;
end $$;

-- Patient result lookup. Called ONLY by the server (api/result.js) with the
-- service key, never from the browser. Locks a code after 5 wrong tries and
-- an address after 20 wrong tries in 15 minutes.
create function public.result_lookup(p_code text, p_last4 text, p_ip text)
returns table (status text, result_path text, patient_name text, released_at timestamptz,
               expires_at timestamptz)
language plpgsql volatile security definer set search_path = public as $$
declare o record;
begin
  if (select count(*) from public.result_attempts
       where not ok and at > now() - interval '15 minutes' and ip = p_ip) >= 20
     or (select count(*) from public.result_attempts
          where not ok and at > now() - interval '15 minutes' and code = p_code) >= 5 then
    return query select 'locked'::text, null::text, null::text, null::timestamptz, null::timestamptz;
    return;
  end if;

  select ord.id, ord.status, ord.result_path, ord.released_at, ord.result_expires_at, pt.full_name
    into o
    from public.orders ord join public.patients pt on pt.id = ord.patient_id
   where ord.code = p_code and right(pt.phone, 4) = p_last4;

  if o.id is null then
    insert into public.result_attempts (ip, code, ok) values (p_ip, p_code, false);
    return query select 'not_found'::text, null::text, null::text, null::timestamptz, null::timestamptz;
    return;
  end if;

  insert into public.result_attempts (ip, code, ok) values (p_ip, p_code, true);
  insert into public.audit_log (action, order_id, details)
  values ('result.lookup', o.id, jsonb_build_object('ip', p_ip, 'status', o.status));

  if o.status = 'cancelled' then
    return query select 'not_found'::text, null::text, null::text, null::timestamptz, null::timestamptz;
  elsif o.status <> 'released' then
    return query select 'not_ready'::text, null::text, split_part(o.full_name, ' ', 1), null::timestamptz, null::timestamptz;
  elsif o.result_expires_at < now() then
    return query select 'expired'::text, null::text, split_part(o.full_name, ' ', 1), o.released_at, o.result_expires_at;
  else
    return query select 'ok'::text, o.result_path, split_part(o.full_name, ' ', 1), o.released_at, o.result_expires_at;
  end if;
end $$;

-- =====================================================================
-- Row level security
-- =====================================================================
alter table public.staff              enable row level security;
alter table public.doctors            enable row level security;
alter table public.doctor_rates       enable row level security;
alter table public.patients           enable row level security;
alter table public.orders             enable row level security;
alter table public.order_tests        enable row level security;
alter table public.order_commissions  enable row level security;
alter table public.commission_payouts enable row level security;
alter table public.audit_log          enable row level security;
alter table public.result_attempts    enable row level security;

-- staff: everyone on staff sees the team; only the admin edits it.
-- New logins are created by api/staff.js with the service key.
create policy staff_read   on public.staff for select to authenticated using (public.is_staff() or id = auth.uid());
create policy staff_admin  on public.staff for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy staff_delete on public.staff for delete to authenticated using (public.is_admin() and id <> auth.uid());

-- doctors: all staff read and add (reception registers new referrers); admin edits and removes.
create policy doctors_read   on public.doctors for select to authenticated using (public.is_staff());
create policy doctors_insert on public.doctors for insert to authenticated with check (public.is_staff());
create policy doctors_update on public.doctors for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy doctors_delete on public.doctors for delete to authenticated using (public.is_admin());

-- doctor_rates / commissions / payouts / audit: admin only.
create policy rates_admin    on public.doctor_rates       for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy comm_admin     on public.order_commissions  for select to authenticated using (public.is_admin());
create policy payouts_admin  on public.commission_payouts for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy audit_admin    on public.audit_log          for select to authenticated using (public.is_admin());
create policy audit_backup   on public.audit_log          for insert to authenticated
  with check (public.is_admin() and action = 'backup.export' and actor = auth.uid());

-- patients, visits, tests: all active staff; deleting is admin only.
create policy patients_rw     on public.patients for select to authenticated using (public.is_staff());
create policy patients_insert on public.patients for insert to authenticated with check (public.is_staff());
create policy patients_update on public.patients for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy patients_delete on public.patients for delete to authenticated using (public.is_admin());

create policy orders_read   on public.orders for select to authenticated using (public.is_staff());
create policy orders_insert on public.orders for insert to authenticated with check (public.is_staff());
create policy orders_update on public.orders for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy orders_delete on public.orders for delete to authenticated using (public.is_admin());

create policy tests_read  on public.order_tests for select to authenticated using (public.is_staff());
create policy tests_write on public.order_tests for insert to authenticated with check (
  public.is_staff() and exists (select 1 from public.orders o where o.id = order_id and o.status = 'registered'));
create policy tests_del   on public.order_tests for delete to authenticated using (
  public.is_staff() and exists (select 1 from public.orders o where o.id = order_id and o.status = 'registered'));

-- Nobody but the server touches result_attempts. No policies = no access.

-- Function permissions: the lookup is server-only.
revoke all on function public.result_lookup(text, text, text) from public, anon, authenticated;
grant execute on function public.result_lookup(text, text, text) to service_role;
revoke all on function public.public_team() from public;
grant execute on function public.public_team() to anon, authenticated;
revoke all on function public.new_order_code() from public, anon;
grant execute on function public.new_order_code() to authenticated;
revoke all on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb) from public, anon;
grant execute on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb) to authenticated;

-- Table privileges: browsers never use the anon role for data.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.doctor_month_report to authenticated;
-- The server functions (api/*.js) use the service_role key. New Supabase
-- projects no longer grant it table access by default.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- =====================================================================
-- File storage
-- =====================================================================
insert into storage.buckets (id, name, public) values
  ('results', 'results', false),
  ('staff-photos', 'staff-photos', true)
on conflict (id) do nothing;

-- Results: private. Staff can read; specialist/admin can upload or replace.
create policy results_read on storage.objects for select to authenticated
  using (bucket_id = 'results' and public.is_staff());
create policy results_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'results' and public.my_role() in ('admin', 'tech'));
create policy results_update on storage.objects for update to authenticated
  using (bucket_id = 'results' and public.my_role() in ('admin', 'tech'));
create policy results_delete on storage.objects for delete to authenticated
  using (bucket_id = 'results' and public.is_admin());

-- Staff photos: public to view, admin to manage.
create policy photos_write on storage.objects for insert to authenticated
  with check (bucket_id = 'staff-photos' and public.is_admin());
create policy photos_update on storage.objects for update to authenticated
  using (bucket_id = 'staff-photos' and public.is_admin());
create policy photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'staff-photos' and public.is_admin());
