-- 034: دليل المضادات الحيوية للمزارع.
-- القايمة الأساسية جوه السيستم (js/culture.js). الجدول ده بيحفظ تعديلات المدير والمضادات اللي يضيفها.
-- آمن لو اتشغل أكتر من مرة.

create table if not exists public.antibiotics (
  key         text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
  code        text not null default '',
  name        text not null check (length(trim(name)) > 1),
  class       text not null default '',
  tier        int  not null default 2 check (tier between 1 and 3),
  groups      text[] not null default '{}',
  site        text not null default '' check (site in ('', 'urine', 'not_urine')),
  not_csf     boolean not null default false,
  brands      text not null default '',
  note        text not null default '',
  zones       jsonb not null default '{}'::jsonb check (jsonb_typeof(zones) = 'object'),
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

alter table public.antibiotics enable row level security;
drop policy if exists ab_read  on public.antibiotics;
drop policy if exists ab_admin on public.antibiotics;
create policy ab_read  on public.antibiotics for select to authenticated using (public.is_staff());
create policy ab_admin on public.antibiotics for all    to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.antibiotics from anon;
grant select, insert, update, delete on public.antibiotics to authenticated, service_role;

notify pgrst, 'reload schema';
