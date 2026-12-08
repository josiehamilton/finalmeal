-- Real device checks (Phase 8, Task 4): one-time challenges for App Attest and Play Integrity.
--  1. attestation_challenges: a fresh random challenge per check, single use, valid 5 minutes.
--  2. issue_attestation_challenge (signed-in people) and consume_attestation_challenge (service role).
--  3. device_attestations.key_id, and record_attestation takes it (old 3-argument function dropped).
--  4. run_cleanup also deletes challenges older than a day (body from 20261208110000_schedules.sql).
--  5. export_my_data lists each device check's key id (body from 20261207150100).

create table public.attestation_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  challenge text unique not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index attestation_challenges_user_idx on public.attestation_challenges (user_id, created_at);
alter table public.attestation_challenges enable row level security;
revoke all on public.attestation_challenges from anon, authenticated;

create function public.issue_attestation_challenge()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_challenge text;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'profile_not_found';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('issue_attestation_challenge:' || v_uid::text, 0));
  if (select count(*) from public.attestation_challenges
      where user_id = v_uid and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'attest_limit';
  end if;
  v_challenge := translate(encode(extensions.gen_random_bytes(32), 'base64'), E'+/=\n', '-_');
  insert into public.attestation_challenges (user_id, challenge) values (v_uid, v_challenge);
  return v_challenge;
end;
$$;

create function public.consume_attestation_challenge(p_user_id uuid, p_challenge text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.attestation_challenges
  set used_at = now()
  where user_id = p_user_id
    and challenge = p_challenge
    and used_at is null
    and created_at > now() - interval '5 minutes'
  returning id into v_id;
  return v_id is not null;
end;
$$;

revoke all on function public.issue_attestation_challenge() from public, anon, authenticated;
grant execute on function public.issue_attestation_challenge() to authenticated;
revoke all on function public.consume_attestation_challenge(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_attestation_challenge(uuid, text) to service_role;

-- ---------------------------------------------------------------- key id on device checks
alter table public.device_attestations add column key_id text;

drop function public.record_attestation(uuid, text, text);
create function public.record_attestation(
  p_user_id uuid, p_platform text, p_result text, p_key_id text default null
)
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
  insert into public.device_attestations (user_id, platform, result, key_id)
  values (p_user_id, p_platform, p_result, p_key_id);
  return p_result;
end;
$$;
revoke all on function public.record_attestation(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.record_attestation(uuid, text, text, text) to service_role;

-- ---------------------------------------------------------------- cleanup
create or replace function public.run_cleanup()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outbox integer;
  v_tickets integer;
  v_follow integer;
  v_save integer;
  v_list integer;
  v_challenges integer;
begin
  delete from public.push_outbox
  where status in ('sent', 'failed', 'skipped')
    and coalesce(sent_at, created_at) < now() - interval '30 days';
  get diagnostics v_outbox = row_count;
  delete from public.push_tickets where created_at < now() - interval '2 days';
  get diagnostics v_tickets = row_count;
  delete from public.follow_push_log where last_pushed_at < now() - interval '2 days';
  get diagnostics v_follow = row_count;
  delete from public.save_push_log where last_pushed_at < now() - interval '2 days';
  get diagnostics v_save = row_count;
  delete from public.list_save_push_log where last_pushed_at < now() - interval '2 days';
  get diagnostics v_list = row_count;
  delete from public.attestation_challenges where created_at < now() - interval '1 day';
  get diagnostics v_challenges = row_count;
  return jsonb_build_object(
    'push_outbox', v_outbox,
    'push_tickets', v_tickets,
    'follow_push_log', v_follow,
    'save_push_log', v_save,
    'list_save_push_log', v_list,
    'attestation_challenges', v_challenges
  );
end;
$$;
revoke all on function public.run_cleanup() from public, anon, authenticated;
grant execute on function public.run_cleanup() to service_role;

-- ---------------------------------------------------------------- data export
create or replace function public.export_my_data()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_profile jsonb;
  v_picks jsonb;
  v_personal jsonb;
  v_followers jsonb;
  v_following jsonb;
  v_saves jsonb;
  v_lists jsonb;
  v_blocked jsonb;
  v_settings jsonb;
  v_reports jsonb;
  v_spots jsonb;
  v_devices jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select jsonb_build_object(
           'username', p.username::text,
           'display_name', p.display_name,
           'bio', p.bio,
           'avatar_path', p.avatar_path,
           'home_city', case when c.id is null then null else public.city_label(c) end,
           'show_home_city', p.show_home_city,
           'visibility', p.visibility,
           'created_at', p.created_at)
    into v_profile
  from public.profiles p
  left join public.cities c on c.id = p.home_city_id
  where p.id = v_uid;
  if v_profile is null then
    raise exception 'profile_not_found';
  end if;

  -- One export at a time per person, so the 5-a-day count cannot be raced past.
  perform pg_advisory_xact_lock(hashtextextended('data_export:' || v_uid::text, 0));
  if (select count(*) from public.data_exports e
      where e.user_id = v_uid and e.created_at > v_now - interval '24 hours') >= 5 then
    raise exception 'export_limit';
  end if;
  insert into public.data_exports (user_id) values (v_uid);

  -- Finals by slot, then honorable mentions newest first (the order of get_profile_picks).
  select coalesce(jsonb_agg(jsonb_build_object(
           'tier', k.tier,
           'slot', k.slot,
           'dish', d.name,
           'original_dish_name', k.original_dish_name,
           'place', jsonb_build_object('name', pl.name, 'address', pl.address, 'area', pl.area,
                                       'city', pl.city, 'region', pl.region, 'country', pl.country),
           'note', k.note,
           'tags', coalesce((
             select jsonb_agg(jsonb_build_object('kind', t.kind, 'name', t.name)
                              order by t.kind, t.name, t.id)
             from public.pick_tags pt
             join public.tags t on t.id = pt.tag_id
             where pt.pick_id = k.id and (t.owner_id is null or t.owner_id = v_uid)), '[]'::jsonb),
           'photo_path', k.photo_path,
           'created_at', k.created_at,
           'updated_at', k.updated_at)
         order by (k.tier <> 'final'), k.slot, k.created_at desc, k.id), '[]'::jsonb)
    into v_picks
  from public.picks k
  join public.dishes d on d.id = k.dish_id
  join public.places pl on pl.id = d.place_id
  where k.user_id = v_uid;

  select coalesce(jsonb_agg(t.name order by t.created_at, t.name, t.id), '[]'::jsonb)
    into v_personal
  from public.tags t where t.owner_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'username', p.username::text, 'status', f.status, 'since', f.created_at)
         order by f.created_at, p.username::text), '[]'::jsonb)
    into v_followers
  from public.follows f join public.profiles p on p.id = f.follower_id
  where f.followee_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'username', p.username::text, 'status', f.status, 'since', f.created_at)
         order by f.created_at, p.username::text), '[]'::jsonb)
    into v_following
  from public.follows f join public.profiles p on p.id = f.followee_id
  where f.follower_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'dish', d.name, 'place', pl.name, 'saved_at', s.created_at)
         order by s.created_at, d.name, s.dish_id), '[]'::jsonb)
    into v_saves
  from public.saves s
  join public.dishes d on d.id = s.dish_id
  join public.places pl on pl.id = d.place_id
  where s.user_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'title', l.title, 'slug', l.slug::text, 'note', l.note, 'filter', public._export_list_filter(l.filter, v_uid),
           'is_active', l.is_active, 'created_at', l.created_at)
         order by l.created_at, l.id), '[]'::jsonb)
    into v_lists
  from public.shared_lists l where l.owner_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object('username', p.username::text, 'since', b.created_at)
         order by b.created_at, p.username::text), '[]'::jsonb)
    into v_blocked
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = v_uid;

  select jsonb_build_object(
           'push_dethroned', n.push_dethroned, 'push_new_followers', n.push_new_followers,
           'push_saves', n.push_saves, 'push_friends_finals', n.push_friends_finals)
    into v_settings
  from public.notification_preferences n where n.user_id = v_uid;
  v_settings := coalesce(v_settings, jsonb_build_object(
    'push_dethroned', true, 'push_new_followers', true, 'push_saves', true, 'push_friends_finals', true));

  select coalesce(jsonb_agg(jsonb_build_object(
           'target_type', r.target_type, 'reason', r.reason, 'details', r.details,
           'status', r.status, 'created_at', r.created_at)
         order by r.created_at, r.id), '[]'::jsonb)
    into v_reports
  from public.reports r where r.reporter_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', pl.name, 'address', pl.address, 'city', pl.city, 'created_at', pl.created_at)
         order by pl.created_at, pl.id), '[]'::jsonb)
    into v_spots
  from public.places pl where pl.created_by = v_uid and pl.source = 'custom';

  select coalesce(jsonb_agg(jsonb_build_object(
           'platform', a.platform, 'result', a.result, 'key_id', a.key_id, 'checked_at', a.checked_at)
         order by a.checked_at, a.id), '[]'::jsonb)
    into v_devices
  from public.device_attestations a where a.user_id = v_uid;

  return jsonb_build_object(
    'format', 'final-meal-export',
    'version', 1,
    'exported_at', v_now,
    'profile', v_profile,
    'picks', v_picks,
    'personal_tags', v_personal,
    'followers', v_followers,
    'following', v_following,
    'saves', v_saves,
    'shared_lists', v_lists,
    'blocked', v_blocked,
    'notification_settings', v_settings,
    'reports_filed', v_reports,
    'custom_spots_added', v_spots,
    'devices', v_devices);
end;
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
