-- Reports and moderation fixes (Phase 7, Task 4, fix round 1).
--  1. _check_report_threshold counts only reports filed after the person's latest moderator
--     decision (a trust_events row with reason 'moderator'), so an unflag is not undone by the
--     next report. It also takes a per-person lock, so two simultaneous reports cannot both
--     miss the flag.
--  2. The mod_* functions compare usernames and slugs (citext) case-insensitively.
-- Grants are unchanged (create or replace keeps them).

create or replace function public._check_report_threshold(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_level public.trust_level;
  v_since timestamptz;
  v_n integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('report_threshold:' || p_user::text, 0));
  select trust_level into v_level from public.profiles where id = p_user;
  if not found or v_level = 'flagged' then
    return;
  end if;
  select max(t.created_at) into v_since
  from public.trust_events t where t.user_id = p_user and t.reason = 'moderator';
  select count(distinct r.reporter_id) into v_n
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id and rp.trust_level = 'trusted'
  where r.status = 'open'
    and r.created_at > now() - interval '30 days'
    and r.created_at > coalesce(v_since, '-infinity'::timestamptz)
    and (
      (r.target_type = 'profile' and r.target_id = p_user)
      or (r.target_type = 'pick'
          and r.target_id in (select k.id from public.picks k where k.user_id = p_user))
      or (r.target_type = 'list'
          and r.target_id in (select l.id from public.shared_lists l where l.owner_id = p_user))
    );
  if v_n >= 3 then
    perform public._set_trust(p_user, 'flagged', 'reports');
  end if;
end;
$$;

create or replace function public.mod_set_trust(
  p_username text, p_level public.trust_level, p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.profiles
  where username operator(extensions.=) p_username::extensions.citext;
  if v_id is null then
    raise exception 'profile_not_found';
  end if;
  perform public._set_trust(v_id, p_level, 'moderator', nullif(btrim(p_note), ''));
end;
$$;

create or replace function public.mod_turn_off_list(p_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shared_lists set is_active = false
  where slug operator(extensions.=) p_slug::extensions.citext;
  if not found then
    raise exception 'list_not_found';
  end if;
end;
$$;

create or replace function public.mod_whois(p_username text)
returns table (
  trust_level public.trust_level, created_at timestamptz, event_at timestamptz,
  from_level public.trust_level, to_level public.trust_level, reason text, note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles pp
    where pp.username operator(extensions.=) p_username::extensions.citext
  ) then
    raise exception 'profile_not_found';
  end if;
  return query
  select p.trust_level, p.created_at, e.created_at, e.from_level, e.to_level, e.reason, e.note
  from public.profiles p
  left join lateral (
    select t.created_at, t.from_level, t.to_level, t.reason, t.note
    from public.trust_events t where t.user_id = p.id
    order by t.created_at desc, t.id limit 5
  ) e on true
  where p.username operator(extensions.=) p_username::extensions.citext
  order by e.created_at desc nulls last;
end;
$$;
