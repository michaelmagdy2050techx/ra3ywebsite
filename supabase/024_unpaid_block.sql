-- 024: a released result stays locked for the patient while the visit has
-- an unpaid balance (net - paid > 0). The patient sees the amount due
-- instead of the file. Run after 023_expansion_700.sql. Safe to run more than once.

drop function if exists public.result_lookup(text, text, text);

create function public.result_lookup(p_code text, p_last4 text, p_ip text)
returns table (status text, result_path text, patient_name text, released_at timestamptz,
               expires_at timestamptz, due numeric)
language plpgsql volatile security definer set search_path = public as $$
declare o record; v_due numeric;
begin
  if (select count(*) from public.result_attempts
       where not ok and at > now() - interval '15 minutes' and ip = p_ip) >= 20
     or (select count(*) from public.result_attempts
          where not ok and at > now() - interval '15 minutes' and code = p_code) >= 5 then
    return query select 'locked'::text, null::text, null::text, null::timestamptz, null::timestamptz, null::numeric;
    return;
  end if;

  select ord.id, ord.status, ord.result_path, ord.released_at, ord.result_expires_at,
         ord.net, ord.paid, pt.full_name
    into o
    from public.orders ord join public.patients pt on pt.id = ord.patient_id
   where ord.code = p_code and right(pt.phone, 4) = p_last4;

  if o.id is null then
    insert into public.result_attempts (ip, code, ok) values (p_ip, p_code, false);
    return query select 'not_found'::text, null::text, null::text, null::timestamptz, null::timestamptz, null::numeric;
    return;
  end if;

  v_due := greatest(coalesce(o.net, 0) - coalesce(o.paid, 0), 0);

  insert into public.result_attempts (ip, code, ok) values (p_ip, p_code, true);
  insert into public.audit_log (action, order_id, details)
  values ('result.lookup', o.id, jsonb_build_object('ip', p_ip, 'status', o.status, 'due', v_due));

  if o.status = 'cancelled' then
    return query select 'not_found'::text, null::text, null::text, null::timestamptz, null::timestamptz, null::numeric;
  elsif o.status <> 'released' then
    return query select 'not_ready'::text, null::text, split_part(o.full_name, ' ', 1), null::timestamptz, null::timestamptz, null::numeric;
  elsif o.result_expires_at < now() then
    return query select 'expired'::text, null::text, split_part(o.full_name, ' ', 1), o.released_at, o.result_expires_at, null::numeric;
  elsif v_due > 0 then
    -- No file path: the API cannot sign a download link.
    return query select 'unpaid'::text, null::text, split_part(o.full_name, ' ', 1), o.released_at, o.result_expires_at, v_due;
  else
    return query select 'ok'::text, o.result_path, split_part(o.full_name, ' ', 1), o.released_at, o.result_expires_at, null::numeric;
  end if;
end $$;

revoke all on function public.result_lookup(text, text, text) from public, anon, authenticated;
grant execute on function public.result_lookup(text, text, text) to service_role;
