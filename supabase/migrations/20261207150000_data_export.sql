-- Data export (Phase 7, Task 7). export_my_data() returns everything a person has added or controls
-- as one JSON document, and logs each call so a person can download at most 5 times per rolling
-- 24 hours. It never returns ids, trust level, trust events, reports about the person, or other
-- people's personal tags or notes (see docs/ops/supabase.md, "Data export").

create table public.data_exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index data_exports_user_created on public.data_exports (user_id, created_at desc);
alter table public.data_exports enable row level security;
revoke all on public.data_exports from public, anon, authenticated;

create function public.export_my_data()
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
           'title', l.title, 'slug', l.slug::text, 'note', l.note, 'filter', l.filter,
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
           'platform', a.platform, 'result', a.result, 'checked_at', a.checked_at)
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
