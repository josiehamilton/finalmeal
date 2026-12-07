-- Trust levels and device attestation (Phase 7, Task 3).
--  1. pg_cron, and trust_events (a log of every level change; clients can't read it).
--  2. _trust_rule_met / _evaluate_trust / _set_trust: the spec §4 rule. Trust is sticky.
--  3. Triggers that re-check a `new` person when a pick, bio, photo or attestation arrives.
--  4. refresh_trust_levels(), the hourly sweep that lets the "3 days old" part of the rule pass.
--  5. record_attestation (service role, called by the attest-device Edge Function).
--  6. search_people: a flagged person only shows to people who actively follow them.

create extension if not exists pg_cron with schema pg_catalog;

-- ---------------------------------------------------------------- trust_events
create table public.trust_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  from_level public.trust_level not null,
  to_level public.trust_level not null,
  reason text not null check (reason in ('rule', 'reports', 'moderator')),
  note text,
  created_at timestamptz not null default now()
);
create index trust_events_user_idx on public.trust_events (user_id, created_at);
alter table public.trust_events enable row level security;
revoke all on public.trust_events from anon, authenticated;

-- ---------------------------------------------------------------- the rule
-- Spec §4, exactly, ignoring the person's current level: at least 3 days old; a photo or a
-- non-blank bio; at least 2 picks at 2 different places; one passed attestation.
create function public._trust_rule_met(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user
      and p.created_at <= now() - interval '3 days'
      and (p.avatar_path is not null or btrim(coalesce(p.bio, '')) <> '')
      and (
        select count(distinct d.place_id)
        from public.picks k join public.dishes d on d.id = k.dish_id
        where k.user_id = p.id
      ) >= 2
      and exists (
        select 1 from public.device_attestations a where a.user_id = p.id and a.result = 'passed'
      )
  );
$$;

-- Promotes `new` to `trusted` when the rule is met. Never touches `trusted` or `flagged`.
create function public._evaluate_trust(p_user uuid)
returns public.trust_level
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_level public.trust_level;
begin
  select trust_level into v_level from public.profiles where id = p_user for update;
  if not found then
    return null;
  end if;
  if v_level = 'new' and public._trust_rule_met(p_user) then
    update public.profiles set trust_level = 'trusted' where id = p_user;
    insert into public.trust_events (user_id, from_level, to_level, reason)
    values (p_user, 'new', 'trusted', 'rule');
    return 'trusted';
  end if;
  return v_level;
end;
$$;

-- Writes a level and, when it changes, an event. Moving to `new` re-evaluates straight away.
create function public._set_trust(
  p_user uuid, p_level public.trust_level, p_reason text, p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.trust_level;
begin
  select trust_level into v_old from public.profiles where id = p_user for update;
  if not found then
    return;
  end if;
  if v_old is distinct from p_level then
    update public.profiles set trust_level = p_level where id = p_user;
    insert into public.trust_events (user_id, from_level, to_level, reason, note)
    values (p_user, v_old, p_level, p_reason, p_note);
  end if;
  if p_level = 'new' then
    perform public._evaluate_trust(p_user);
  end if;
end;
$$;

-- ---------------------------------------------------------------- triggers
create function public._trust_trigger_user_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._evaluate_trust(new.user_id);
  return null;
end;
$$;

create function public._trust_trigger_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.trust_level = 'new' then
    perform public._evaluate_trust(new.id);
  end if;
  return null;
end;
$$;

create trigger picks_evaluate_trust after insert on public.picks
  for each row execute function public._trust_trigger_user_id();
create trigger profiles_evaluate_trust after update of bio, avatar_path on public.profiles
  for each row when (new.trust_level = 'new') execute function public._trust_trigger_profile();
create trigger device_attestations_evaluate_trust after insert on public.device_attestations
  for each row execute function public._trust_trigger_user_id();

-- ---------------------------------------------------------------- the hourly sweep
create function public.refresh_trust_levels()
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
  loop
    if public._evaluate_trust(v_id) = 'trusted' then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$$;

select cron.schedule('refresh-trust-levels', '17 * * * *', 'select public.refresh_trust_levels()');

-- ---------------------------------------------------------------- attestation
create function public.record_attestation(p_user_id uuid, p_platform text, p_result text)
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

-- ---------------------------------------------------------------- people search
-- The previous body (20261105100000_discover.sql) with one rule added: a flagged person appears
-- only to people who actively follow them (the caller is never in their own results).
drop function public.search_people(text, integer);
create function public.search_people(p_q text, p_limit integer default 20)
returns table (
  id uuid, username text, display_name text, avatar_path text, viewer_follow text,
  follows_viewer boolean, is_me boolean, followers_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.username::text, p.display_name, p.avatar_path,
    coalesce(vf.status::text, 'none'),
    fv.follower_id is not null,
    false,
    c.n::integer
  from (select (select auth.uid()) as uid) me
  join public.profiles p on p.id <> me.uid
  cross join lateral (select public._person_match(p.username::text, p.display_name, p_q) as tier) m
  cross join lateral (
    select count(*) as n from public.follows f where f.followee_id = p.id and f.status = 'active'
  ) c
  left join public.follows vf on vf.follower_id = me.uid and vf.followee_id = p.id
  left join public.follows fv on fv.follower_id = p.id and fv.followee_id = me.uid and fv.status = 'active'
  where m.tier > 0
    and not public._is_blocked(me.uid, p.id)
    and (p.trust_level <> 'flagged' or vf.status = 'active')
  order by m.tier, c.n desc, p.username
  limit least(greatest(coalesce(p_limit, 20), 0), 50);
$$;

-- ---------------------------------------------------------------- privileges
revoke all on function public._trust_rule_met(uuid) from public, anon, authenticated;
revoke all on function public._evaluate_trust(uuid) from public, anon, authenticated;
revoke all on function public._set_trust(uuid, public.trust_level, text, text)
  from public, anon, authenticated;
revoke all on function public._trust_trigger_user_id() from public, anon, authenticated;
revoke all on function public._trust_trigger_profile() from public, anon, authenticated;
revoke all on function public.refresh_trust_levels() from public, anon, authenticated;
revoke all on function public.record_attestation(uuid, text, text) from public, anon, authenticated;
grant execute on function public.refresh_trust_levels() to service_role;
grant execute on function public.record_attestation(uuid, text, text) to service_role;
revoke all on function public.search_people(text, integer) from public, anon;
grant execute on function public.search_people(text, integer) to authenticated;
