-- 025: registration upgrades.
--   * test_groups: ready-made test groups the reception adds in one click
--   * orders.clinical: fasting, medicines and other questions asked before sampling
--   * orders.due_at: when the result will be ready (printed on the receipt)
--   * register_visit() takes the two new fields
-- Run after 024_unpaid_block.sql. Safe to run more than once.

-- ---------------------------------------------------------------------
-- Ready-made test groups (admin edits, all staff use)
-- items: [{ "key": "<id from js/tests-data.js or empty>", "name": "...", "price": 0 }]
-- ---------------------------------------------------------------------
create table if not exists public.test_groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 1),
  items       jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  sort_order  int not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

alter table public.test_groups enable row level security;
drop policy if exists groups_read  on public.test_groups;
drop policy if exists groups_admin on public.test_groups;
create policy groups_read  on public.test_groups for select to authenticated using (public.is_staff());
create policy groups_admin on public.test_groups for all    to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.test_groups from anon;
grant select, insert, update, delete on public.test_groups to authenticated, service_role;

-- A few common groups to start from (no prices: the admin sets them).
insert into public.test_groups (name, items, sort_order)
select v.name, v.items::jsonb, v.sort_order
  from (values
    ('وظائف كبد', '[{"key":"alt","name":"ALT – إنزيم الكبد ALT","price":0},{"key":"ast","name":"AST – إنزيم الكبد AST","price":0},{"key":"alp","name":"ALP – الفوسفاتيز القلوي","price":0},{"key":"ggt","name":"GGT – إنزيم GGT","price":0},{"key":"bili","name":"Bilirubin – الصفرا (كلية ومباشرة)","price":0},{"key":"alb","name":"Albumin – الألبومين","price":0},{"key":"tp","name":"T. Protein – البروتين الكلي والجلوبيولين","price":0}]', 1),
    ('وظائف كلى', '[{"key":"urea","name":"Urea – اليوريا","price":0},{"key":"creat","name":"Creatinine – الكرياتينين","price":0},{"key":"uric","name":"Uric acid – حمض اليوريك","price":0}]', 2),
    ('دهون كاملة', '[{"key":"chol","name":"Cholesterol – الكوليسترول الكلي","price":0},{"key":"tg","name":"TG – الدهون الثلاثية","price":0},{"key":"hdl","name":"HDL – الكوليسترول النافع HDL","price":0},{"key":"ldl","name":"LDL – الكوليسترول الضار LDL","price":0}]', 3),
    ('غدة درقية', '[{"key":"tsh","name":"TSH – هرمون الغدة الدرقية TSH","price":0},{"key":"ft4","name":"Free T4 – هرمون T4 الحر","price":0},{"key":"ft3","name":"Free T3 – هرمون T3 الحر","price":0}]', 4),
    ('سكر', '[{"key":"fbs","name":"FBS – سكر صائم","price":0},{"key":"pp","name":"2h-PP – سكر فاطر (بعد الأكل بساعتين)","price":0},{"key":"hba1c","name":"HbA1c – السكر التراكمي","price":0}]', 5)
  ) as v(name, items, sort_order)
 where not exists (select 1 from public.test_groups);

-- ---------------------------------------------------------------------
-- New visit fields
-- clinical: { "fasting": true, "fasting_hours": 10, "meds": ["diabetes", ...],
--             "pregnant": false, "transfusion": false, "contrast": false,
--             "smoker": false, "outside_sample": false }
-- ---------------------------------------------------------------------
alter table public.orders add column if not exists clinical jsonb not null default '{}'::jsonb;
alter table public.orders add column if not exists due_at   timestamptz;
create index if not exists orders_due_idx on public.orders (due_at) where status in ('registered', 'ready');

-- ---------------------------------------------------------------------
-- register_visit with the new fields
-- ---------------------------------------------------------------------
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb);
drop function if exists public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz);

create function public.register_visit(
  p_patient_id uuid, p_patient jsonb, p_doctor_id uuid,
  p_discount numeric, p_paid numeric, p_notes text, p_tests jsonb,
  p_clinical jsonb default '{}'::jsonb, p_due_at timestamptz default null)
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
  insert into public.orders (patient_id, doctor_id, discount, paid, notes, clinical, due_at)
  values (pid, p_doctor_id, coalesce(p_discount, 0), coalesce(p_paid, 0), nullif(trim(p_notes), ''),
          case when jsonb_typeof(p_clinical) = 'object' then p_clinical else '{}'::jsonb end, p_due_at)
  returning id, code into oid, c;
  insert into public.order_tests (order_id, test_key, name, price)
  select oid, nullif(t->>'key', ''), t->>'name', coalesce((t->>'price')::numeric, 0)
    from jsonb_array_elements(p_tests) t;
  return query select oid, c;
end $$;

revoke all on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz) from public, anon;
grant execute on function public.register_visit(uuid, jsonb, uuid, numeric, numeric, text, jsonb, jsonb, timestamptz) to authenticated;
