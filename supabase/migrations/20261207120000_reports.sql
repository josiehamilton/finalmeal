-- Reports and moderation (Phase 7, Task 4).
--  1. reports gets a fixed reason (report_reason), free-text details, resolved_at and a nullable
--     reporter (a deleted account's reports stay, anonymised). Clients can no longer touch the
--     table: reports are filed through report_content only.
--  2. report_content: the rules for who can report what, one open report per reporter and
--     target, 20 new reports per person per rolling 24 hours.
--  3. _check_report_threshold: 3 different trusted reporters with open reports in the last
--     30 days against a person, their picks or their lists flag that person (the MVP's one
--     pattern check). New accounts' reports never count.
--  4. Service-only moderation functions behind `pnpm mod` (scripts/moderation.mjs).

create type public.report_reason as enum (
  'spam', 'offensive', 'harassment', 'private_info', 'undisclosed_owner', 'other'
);

-- ---------------------------------------------------------------- table
drop policy reports_insert_as_reporter on public.reports;
revoke all on public.reports from anon, authenticated;

alter table public.reports rename column reason to details;
alter table public.reports rename constraint reports_reason_check to reports_details_check;
alter table public.reports alter column details drop not null;
alter table public.reports add column reason public.report_reason not null default 'other';
alter table public.reports alter column reason drop default;
alter table public.reports add column resolved_at timestamptz;

alter table public.reports drop constraint reports_reporter_id_fkey;
alter table public.reports alter column reporter_id drop not null;
alter table public.reports
  add constraint reports_reporter_id_fkey foreign key (reporter_id)
  references public.profiles (id) on delete set null;

create index reports_reporter_created on public.reports (reporter_id, created_at desc);
create index reports_target on public.reports (target_type, target_id);
create unique index reports_one_open_per_target
  on public.reports (reporter_id, target_type, target_id) where status = 'open';

-- ---------------------------------------------------------------- helpers
-- The person a report is about: the pick's owner, the profile itself, the list's owner. A place
-- has no owner. Internal.
create function public._report_target_owner(p_type public.report_target, p_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case p_type
    when 'pick' then (select k.user_id from public.picks k where k.id = p_id)
    when 'profile' then (select p.id from public.profiles p where p.id = p_id)
    when 'list' then (select l.owner_id from public.shared_lists l where l.id = p_id)
    else null
  end;
$$;

-- Flags a person when 3 or more different trusted reporters have open reports from the last
-- 30 days against them, their picks or their lists. Internal.
create function public._check_report_threshold(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_level public.trust_level;
  v_n integer;
begin
  select trust_level into v_level from public.profiles where id = p_user;
  if not found or v_level = 'flagged' then
    return;
  end if;
  select count(distinct r.reporter_id) into v_n
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id and rp.trust_level = 'trusted'
  where r.status = 'open'
    and r.created_at > now() - interval '30 days'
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

-- ---------------------------------------------------------------- report_content
create function public.report_content(
  p_target_type public.report_target,
  p_target_id uuid,
  p_reason public.report_reason,
  p_details text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_owner uuid;
  v_ok boolean := false;
  v_details text := nullif(btrim(p_details), '');
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'profile_not_found';
  end if;

  -- Can the caller see the target right now? A missing thing and a hidden one look the same.
  if p_target_type = 'pick' then
    select k.user_id into v_owner from public.picks k where k.id = p_target_id;
    v_ok := v_owner is not null and public._can_see(v_uid, v_owner);
  elsif p_target_type = 'profile' then
    select p.id into v_owner from public.profiles p where p.id = p_target_id;
    v_ok := v_owner is not null and not public._is_blocked(v_uid, v_owner);
  elsif p_target_type = 'list' then
    select l.owner_id into v_owner from public.shared_lists l
    where l.id = p_target_id and l.is_active;
    v_ok := v_owner is not null and not public._is_blocked(v_uid, v_owner);
  elsif p_target_type = 'place' then
    v_ok := exists (select 1 from public.places pl where pl.id = p_target_id and pl.merged_into_id is null);
  end if;
  if not v_ok then
    raise exception 'report_target_unavailable';
  end if;

  if v_owner = v_uid or char_length(coalesce(v_details, '')) > 500 then
    raise exception 'invalid_report';
  end if;

  -- One reporter at a time, so the limit and the one-open-report rule cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended('report_content:' || v_uid::text, 0));

  select r.id into v_id from public.reports r
  where r.reporter_id = v_uid and r.target_type = p_target_type
    and r.target_id = p_target_id and r.status = 'open';
  if found then
    return v_id;
  end if;

  if (select count(*) from public.reports r
      where r.reporter_id = v_uid and r.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'report_limit';
  end if;

  insert into public.reports (reporter_id, target_type, target_id, reason, details)
  values (v_uid, p_target_type, p_target_id, p_reason, v_details)
  returning id into v_id;

  if v_owner is not null then
    perform public._check_report_threshold(v_owner);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------- moderation (service only)
create function public.mod_list_reports(
  p_status public.report_status default 'open',
  p_limit integer default 50
)
returns table (
  id uuid, created_at timestamptz, reason public.report_reason, details text,
  status public.report_status, target_type public.report_target, target_id uuid,
  target_label text, owner_username text, reporter_username text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.created_at, r.reason, r.details, r.status, r.target_type, r.target_id,
    case r.target_type
      when 'pick' then (
        select d.name || ' · ' || pl.name
        from public.picks k
        join public.dishes d on d.id = k.dish_id
        join public.places pl on pl.id = d.place_id
        where k.id = r.target_id)
      when 'profile' then (select '@' || p.username::text from public.profiles p where p.id = r.target_id)
      when 'list' then (select l.title || ' (' || l.slug::text || ')' from public.shared_lists l where l.id = r.target_id)
      else (select pl.name || ', ' || pl.city from public.places pl where pl.id = r.target_id)
    end,
    (select o.username::text from public.profiles o
     where o.id = public._report_target_owner(r.target_type, r.target_id)),
    (select rp.username::text from public.profiles rp where rp.id = r.reporter_id)
  from public.reports r
  where r.status = p_status
  order by r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 50), 1), 500);
$$;

create function public.mod_resolve_report(p_id uuid, p_status public.report_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('actioned', 'dismissed') then
    raise exception 'invalid_report';
  end if;
  update public.reports set status = p_status, resolved_at = now() where id = p_id;
  if not found then
    raise exception 'report_not_found';
  end if;
end;
$$;

create function public.mod_set_trust(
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
  select id into v_id from public.profiles where username = p_username;
  if v_id is null then
    raise exception 'profile_not_found';
  end if;
  perform public._set_trust(v_id, p_level, 'moderator', nullif(btrim(p_note), ''));
end;
$$;

create function public.mod_turn_off_list(p_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shared_lists set is_active = false where slug = p_slug;
  if not found then
    raise exception 'list_not_found';
  end if;
end;
$$;

create function public.mod_whois(p_username text)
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
  if not exists (select 1 from public.profiles where username = p_username) then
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
  where p.username = p_username
  order by e.created_at desc nulls last;
end;
$$;

-- ---------------------------------------------------------------- privileges
revoke all on function public._report_target_owner(public.report_target, uuid) from public, anon, authenticated;
revoke all on function public._check_report_threshold(uuid) from public, anon, authenticated;
revoke all on function public.report_content(public.report_target, uuid, public.report_reason, text) from public, anon;
grant execute on function public.report_content(public.report_target, uuid, public.report_reason, text) to authenticated;

revoke all on function public.mod_list_reports(public.report_status, integer) from public, anon, authenticated;
revoke all on function public.mod_resolve_report(uuid, public.report_status) from public, anon, authenticated;
revoke all on function public.mod_set_trust(text, public.trust_level, text) from public, anon, authenticated;
revoke all on function public.mod_turn_off_list(text) from public, anon, authenticated;
revoke all on function public.mod_whois(text) from public, anon, authenticated;
grant execute on function public.mod_list_reports(public.report_status, integer) to service_role;
grant execute on function public.mod_resolve_report(uuid, public.report_status) to service_role;
grant execute on function public.mod_set_trust(text, public.trust_level, text) to service_role;
grant execute on function public.mod_turn_off_list(text) to service_role;
grant execute on function public.mod_whois(text) to service_role;
