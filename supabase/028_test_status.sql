-- =====================================================================
-- 028: حالة كل تحليل لوحده، وإيميل المريض، وتحليل eAG المحسوب
--   order_tests.finished_at  F  خِلص (اتعمل على الجهاز)
--   order_tests.verified_at  V  اتراجع
--   order_tests.printed_at   P  اتطبع
--   order_tests.delivered_at D  اتسلّم للمريض
-- Safe to run more than once.
-- =====================================================================

alter table public.order_tests add column if not exists finished_at  timestamptz;
alter table public.order_tests add column if not exists finished_by  uuid references public.staff on delete set null;
alter table public.order_tests add column if not exists verified_at  timestamptz;
alter table public.order_tests add column if not exists verified_by  uuid references public.staff on delete set null;
alter table public.order_tests add column if not exists printed_at   timestamptz;
alter table public.order_tests add column if not exists printed_by   uuid references public.staff on delete set null;
alter table public.order_tests add column if not exists delivered_at timestamptz;
alter table public.order_tests add column if not exists delivered_by uuid references public.staff on delete set null;
create index if not exists order_tests_open_idx on public.order_tests (order_id) where delivered_at is null;

-- Visits already released count as finished, verified and printed.
update public.order_tests t
   set finished_at = coalesce(t.finished_at, o.released_at),
       verified_at = coalesce(t.verified_at, o.released_at),
       printed_at  = coalesce(t.printed_at,  o.released_at)
  from public.orders o
 where o.id = t.order_id and o.status = 'released' and t.finished_at is null;

-- ---------------------------------------------------------------------
-- set_test_status(order, tests, step, on)
--   step: finished | verified | printed | delivered
--   F و V للأخصائي أو المدير، P و D لأي موظف، والشيل بعد الاعتماد للمدير بس
--   p_tests null = كل تحاليل الزيارة
-- ---------------------------------------------------------------------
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
  if p_on and p_step = 'verified' then
    -- مينفعش يتراجع قبل ما يخلص
    update public.order_tests set finished_at = coalesce(finished_at, now()), finished_by = coalesce(finished_by, auth.uid())
     where order_id = p_order and (p_tests is null or id = any(p_tests));
  end if;

  execute format(
    'update public.order_tests set %1$I_at = case when $3 then coalesce(%1$I_at, now()) else null end,
                                   %1$I_by = case when $3 then coalesce(%1$I_by, auth.uid()) else null end
      where order_id = $1 and ($2 is null or id = any($2))', p_step)
  using p_order, p_tests, p_on;
  get diagnostics n = row_count;

  -- شيل «خِلص» بيشيل «اتراجع» كمان
  if not p_on and p_step = 'finished' then
    update public.order_tests set verified_at = null, verified_by = null
     where order_id = p_order and (p_tests is null or id = any(p_tests));
  end if;

  insert into public.audit_log (actor, action, order_id, details)
  values (auth.uid(), 'tests.' || p_step || case when p_on then '' else '.undo' end, p_order,
          jsonb_build_object('tests', coalesce(to_jsonb(p_tests), '"all"'::jsonb), 'count', n));
  return n;
end $$;
revoke all on function public.set_test_status(uuid, bigint[], text, boolean) from public, anon;
grant execute on function public.set_test_status(uuid, bigint[], text, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Patient email (for sending the result link)
-- ---------------------------------------------------------------------
alter table public.patients add column if not exists email text;
alter table public.patients drop constraint if exists patients_email_chk;
alter table public.patients add constraint patients_email_chk
  check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- ---------------------------------------------------------------------
-- eAG: متوسط السكر المحسوب من التراكمي (28.7 × HbA1c − 46.7)
-- ---------------------------------------------------------------------
insert into public.analytes (id, test_keys, code, name_ar, name_en, unit, decimals, ref_low, ref_high, sort_order)
select 'eag', array['hba1c', 'diabprof', 'checkup', 'dmscreen'], 'eAG', 'متوسط السكر المحسوب من التراكمي',
       'Estimated average glucose', 'mg/dL', 0, null, 117,
       coalesce((select sort_order from public.analytes where id = 'hba1c'), 0) + 1
 where not exists (select 1 from public.analytes where id = 'eag');

notify pgrst, 'reload schema';
