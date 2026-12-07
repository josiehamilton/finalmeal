-- Trust levels, follow-up (Phase 7, Task 3 review): fewer locks, and no double attestations.
--  1. record_attestation takes a per-person advisory lock first, so two concurrent calls can
--     neither both insert `passed` nor push the person past 10 rows.
--  2. The hourly sweep only visits people who already meet the rule, and the pick and
--     attestation triggers skip anyone who is not `new`, so a trusted person's writes never lock
--     their profile row.
-- Same signatures and grants as 20261207110000_trust_levels.sql (create or replace keeps them).

create or replace function public.record_attestation(p_user_id uuid, p_platform text, p_result text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_platform is null or p_platform not in ('ios', 'android')
     or p_result is null or p_result not in ('passed', 'failed', 'unsupported') then
    raise exception 'invalid_attestation';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('record_attestation:' || p_user_id::text, 0));
  if (select count(*) from public.device_attestations
      where user_id = p_user_id and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'attest_limit';
  end if;
  if exists (
    select 1 from public.device_attestations
    where user_id = p_user_id and platform = p_platform and result = 'passed'
      and created_at > now() - interval '24 hours'
  ) then
    return 'passed';
  end if;
  insert into public.device_attestations (user_id, platform, result)
  values (p_user_id, p_platform, p_result);
  return p_result;
end;
$$;

create or replace function public.refresh_trust_levels()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_n integer := 0;
begin
  for v_id in
    select id from public.profiles
    where trust_level = 'new' and created_at <= now() - interval '3 days'
      and public._trust_rule_met(id)
  loop
    if public._evaluate_trust(v_id) = 'trusted' then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$$;

create or replace function public._trust_trigger_user_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.profiles where id = new.user_id and trust_level = 'new') then
    perform public._evaluate_trust(new.user_id);
  end if;
  return null;
end;
$$;
