-- Abuse limits, push throttles and quiet flagged accounts (Phase 7, Task 5).
--  1. dishes.created_by + dish_limit: at most 50 new dishes per person per 24 hours. Clients never
--     see created_by (column grants, as places does).
--  2. too_many_tags: at most 10 global tag ids and 10 personal tag names per pick.
--  3. Storage: at most 3 avatar objects and 1,000 pick-photo objects per folder, and the uploader
--     must have a profile (a deleted person's still-valid token can't write).
--  4. list_save_push_log: save-all pushes the list owner once per saver per list per 24 hours.
--  5. _fan_out_activity: follow_requested shares follow_push_log with followed; saved_from_list
--     uses list_save_push_log; a flagged actor (except follow_accepted) makes no notification and
--     no push. _push_still_wanted skips a queued push whose actor is now flagged.
--  6. _set_trust and _evaluate_trust lock the profile row FOR NO KEY UPDATE (not FOR UPDATE), so two
--     people reporting each other at the same moment can't deadlock on the follow-up inserts.
-- Everything else in the redefined functions is unchanged from their latest definitions.

-- ---------------------------------------------------------------- 1. dishes.created_by
alter table public.dishes add column created_by uuid references public.profiles on delete set null;
create index dishes_created_by_created_at on public.dishes (created_by, created_at);
revoke select on public.dishes from anon, authenticated;
grant select (id, place_id, name, name_key, merged_into_id, created_at, updated_at)
  on public.dishes to anon, authenticated;

-- ---------------------------------------------------------------- 1. _resolve_dish
create or replace function public._resolve_dish(p_place_id uuid, p_dish_id uuid, p_dish_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_dish_name, ''), '\s+', ' ', 'g'));
  v_key text;
  v_id uuid;
  v_uid uuid := (select auth.uid());
begin
  if not exists (select 1 from public.places where id = p_place_id and merged_into_id is null) then
    raise exception 'place_not_found';
  end if;

  if p_dish_id is not null then
    select id into v_id from public.dishes
    where id = p_dish_id and place_id = p_place_id and merged_into_id is null;
    if v_id is null then
      raise exception 'place_not_found';
    end if;
    return v_id;
  end if;

  if char_length(v_name) not between 1 and 80 then
    raise exception 'invalid_dish_name';
  end if;
  v_key := public.normalize_dish_name(v_name);
  if v_key = '' then
    raise exception 'invalid_dish_name';
  end if;

  select id into v_id from public.dishes
  where place_id = p_place_id and name_key = v_key and merged_into_id is null;
  if v_id is not null then
    return v_id;
  end if;

  select id into v_id from public.dishes
  where place_id = p_place_id and merged_into_id is null
    and extensions.similarity(name_key, v_key) >= 0.85
  order by extensions.similarity(name_key, v_key) desc, created_at, id
  limit 1;
  if v_id is not null then
    return v_id;
  end if;

  -- A new dish: at most 50 per person per 24 hours.
  if (select count(*) from public.dishes
      where created_by = v_uid and created_at > now() - interval '24 hours') >= 50 then
    raise exception 'dish_limit';
  end if;

  -- Two people adding the same new dish at once: the loser's insert does nothing and finds
  -- the winner's row.
  insert into public.dishes (place_id, name, created_by)
  values (p_place_id, v_name, v_uid)
  on conflict (place_id, name_key) where merged_into_id is null do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.dishes
    where place_id = p_place_id and name_key = v_key and merged_into_id is null;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------- 2. _set_pick_tags
create or replace function public._set_pick_tags(p_pick_id uuid, p_tag_ids uuid[], p_personal_tags text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_name text;
  v_tag public.tags;
  v_names text[];
begin
  select coalesce(array_agg(distinct t), '{}') into v_ids
  from unnest(coalesce(p_tag_ids, '{}')) as t
  where t is not null;
  select coalesce(array_agg(distinct lower(btrim(regexp_replace(n, '\s+', ' ', 'g')))), '{}')
  into v_names
  from unnest(coalesce(p_personal_tags, '{}')) as n
  where n is not null and btrim(n) <> '';
  if cardinality(v_ids) > 10 or cardinality(v_names) > 10 then
    raise exception 'too_many_tags';
  end if;
  -- A tag with no owner is a global one (the tags table forbids a personal tag without an owner).
  if cardinality(v_ids) > 0
     and (select count(*) from public.tags where id = any (v_ids) and owner_id is null) <> cardinality(v_ids)
  then
    raise exception 'invalid_tag';
  end if;

  delete from public.pick_tags where pick_id = p_pick_id;
  insert into public.pick_tags (pick_id, tag_id) select p_pick_id, unnest(v_ids);

  foreach v_name in array coalesce(p_personal_tags, '{}') loop
    if v_name is null or btrim(v_name) = '' then
      continue;
    end if;
    v_tag := public.create_personal_tag(v_name);
    insert into public.pick_tags (pick_id, tag_id) values (p_pick_id, v_tag.id)
    on conflict do nothing;
  end loop;
end;
$$;

-- ---------------------------------------------------------------- 3. Storage caps
-- A security definer count: a policy that selected from storage.objects itself would recurse.
create function public._folder_object_count(p_bucket text, p_uid uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from storage.objects o
  where o.bucket_id = p_bucket and o.name like p_uid::text || '/%';
$$;
revoke all on function public._folder_object_count(text, uuid) from public, anon;
grant execute on function public._folder_object_count(text, uuid) to authenticated;

drop policy avatars_insert_own on storage.objects;
create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ ('^' || (select auth.uid())::text || '/avatar-[0-9]+\.jpg$')
    and exists (select 1 from public.profiles where id = (select auth.uid()))
    and public._folder_object_count('avatars', (select auth.uid())) < 3
  );

drop policy pick_photos_insert_own on storage.objects;
create policy pick_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pick-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ ('^' || (select auth.uid())::text || '/pick-[0-9]+\.jpg$')
    and exists (select 1 from public.profiles where id = (select auth.uid()))
    and public._folder_object_count('pick-photos', (select auth.uid())) < 1000
  );

-- ---------------------------------------------------------------- 4. list_save_push_log
create table public.list_save_push_log (
  actor_id uuid not null references public.profiles on delete cascade,
  list_id uuid not null references public.shared_lists on delete cascade,
  last_pushed_at timestamptz not null,
  primary key (actor_id, list_id)
);
alter table public.list_save_push_log enable row level security;
revoke all on public.list_save_push_log from anon, authenticated;
create index list_save_push_log_list on public.list_save_push_log (list_id);

-- ---------------------------------------------------------------- 5. _fan_out_activity
create or replace function public._fan_out_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_act public.activities;
  v_candidates uuid[];
  v_recipients uuid[];
  v_push_to uuid[];
  v_pref text;
  v_actor_name text;
  v_dish text;
  v_other text;
  v_list text;
  v_title text;
  v_body text;
  v_rows integer;
begin
  -- The activity may be gone by commit (an undone follow, a removed pick).
  select * into v_act from public.activities where id = new.id;
  if not found or v_act.type = 'added_honorable' then
    return null;
  end if;
  if v_act.type in ('added_final', 'promoted') and exists (
    select 1 from public.activities d
    where d.type = 'dethroned' and d.pick_id = v_act.pick_id and d.created_at = v_act.created_at
  ) then
    return null;
  end if;

  -- A flagged account is quiet: no notification and no push (an approval is the exception).
  if v_act.type <> 'follow_accepted' and exists (
    select 1 from public.profiles where id = v_act.actor_id and trust_level = 'flagged'
  ) then
    return null;
  end if;

  v_pref := case v_act.type
    when 'dethroned' then 'push_dethroned'
    when 'added_final' then 'push_friends_finals'
    when 'promoted' then 'push_friends_finals'
    when 'saved_pick' then 'push_saves'
    when 'saved_from_list' then 'push_saves'
    else 'push_new_followers'
  end;

  v_candidates := case v_act.type
    when 'followed' then array[v_act.target_user_id]
    when 'follow_requested' then array[v_act.target_user_id]
    when 'follow_accepted' then array[v_act.target_user_id]
    when 'saved_pick' then array(select k.user_id from public.picks k where k.id = v_act.pick_id)
    when 'saved_from_list' then array(select l.owner_id from public.shared_lists l where l.id = v_act.list_id)
    else array(select f.follower_id from public.follows f
               where f.followee_id = v_act.actor_id and f.status = 'active')
  end;

  select coalesce(array_agg(q.r), '{}') into v_recipients
  from (
    select distinct c as r from unnest(v_candidates) c
    where c is not null and c <> v_act.actor_id and not public._is_blocked(v_act.actor_id, c)
  ) q;
  if cardinality(v_recipients) = 0 then
    return null;
  end if;

  if v_act.type not in ('added_final', 'promoted') then
    insert into public.notifications (user_id, activity_id, created_at)
    select r, v_act.id, v_act.created_at from unnest(v_recipients) r;
  end if;

  select coalesce(array_agg(r.uid), '{}') into v_push_to
  from unnest(v_recipients) as r(uid)
  left join public.notification_preferences np on np.user_id = r.uid
  where coalesce(case v_pref
      when 'push_dethroned' then np.push_dethroned
      when 'push_friends_finals' then np.push_friends_finals
      when 'push_saves' then np.push_saves
      else np.push_new_followers
    end, true)
    and exists (select 1 from public.push_tokens t where t.user_id = r.uid);
  if cardinality(v_push_to) = 0 then
    return null;
  end if;

  -- A followed or follow_requested push is skipped when the same person pushed this one (of
  -- either type) in the last 24 hours.
  if v_act.type in ('followed', 'follow_requested') then
    insert into public.follow_push_log (actor_id, user_id, last_pushed_at)
    values (v_act.actor_id, v_push_to[1], now())
    on conflict (actor_id, user_id) do update set last_pushed_at = excluded.last_pushed_at
      where public.follow_push_log.last_pushed_at <= now() - interval '24 hours';
    get diagnostics v_rows = row_count;
    if v_rows = 0 then
      return null;
    end if;
  end if;

  -- A saved_pick push is skipped when the same person already pushed the same pick's owner in
  -- the last 24 hours (save, unsave, save again). Same idea as the followed throttle above;
  -- save_push_log remembers it because unsaving deletes the activity and its push_outbox row.
  if v_act.type = 'saved_pick' then
    insert into public.save_push_log (actor_id, pick_id, last_pushed_at)
    values (v_act.actor_id, v_act.pick_id, now())
    on conflict (actor_id, pick_id) do update set last_pushed_at = excluded.last_pushed_at
      where public.save_push_log.last_pushed_at <= now() - interval '24 hours';
    get diagnostics v_rows = row_count;
    if v_rows = 0 then
      return null;
    end if;
  end if;

  -- A saved_from_list push is skipped when the same person already pushed the list's owner in
  -- the last 24 hours (save all, unsave, save all again).
  if v_act.type = 'saved_from_list' then
    insert into public.list_save_push_log (actor_id, list_id, last_pushed_at)
    values (v_act.actor_id, v_act.list_id, now())
    on conflict (actor_id, list_id) do update set last_pushed_at = excluded.last_pushed_at
      where public.list_save_push_log.last_pushed_at <= now() - interval '24 hours';
    get diagnostics v_rows = row_count;
    if v_rows = 0 then
      return null;
    end if;
  end if;

  select display_name into v_actor_name from public.profiles where id = v_act.actor_id;
  select d.name into v_dish from public.picks k join public.dishes d on d.id = k.dish_id
  where k.id = v_act.pick_id;
  select d.name into v_other from public.picks k join public.dishes d on d.id = k.dish_id
  where k.id = v_act.other_pick_id;
  select title into v_list from public.shared_lists where id = v_act.list_id;
  select t.title, t.body into v_title, v_body
  from public._push_text(v_act.type, v_actor_name, v_dish, v_other, v_list) t;

  insert into public.push_outbox (user_id, activity_id, title, body, data)
  select u, v_act.id, v_title, v_body,
    jsonb_strip_nulls(jsonb_build_object(
      'type', v_act.type::text, 'pickId', v_act.pick_id, 'userId', v_act.actor_id))
  from unnest(v_push_to) u;
  return null;
end;
$$;

-- ---------------------------------------------------------------- 5. _push_still_wanted
create or replace function public._push_still_wanted(p_user uuid, p_activity uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.activities a
    left join public.notification_preferences np on np.user_id = p_user
    where a.id = p_activity
      and not public._is_blocked(a.actor_id, p_user)
      and not exists (select 1 from public.profiles ap
                      where ap.id = a.actor_id and ap.trust_level = 'flagged'
                        and a.type <> 'follow_accepted')
      and (a.type not in ('dethroned', 'added_final', 'promoted') or public._can_see(p_user, a.actor_id))
      and coalesce(case a.type
          when 'dethroned' then np.push_dethroned
          when 'added_final' then np.push_friends_finals
          when 'promoted' then np.push_friends_finals
          when 'saved_pick' then np.push_saves
          when 'saved_from_list' then np.push_saves
          else np.push_new_followers
        end, true)
  );
$$;

-- ---------------------------------------------------------------- 6. _evaluate_trust
create or replace function public._evaluate_trust(p_user uuid)
returns public.trust_level
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_level public.trust_level;
begin
  select trust_level into v_level from public.profiles where id = p_user for no key update;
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

-- ---------------------------------------------------------------- 6. _set_trust
create or replace function public._set_trust(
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
  select trust_level into v_old from public.profiles where id = p_user for no key update;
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
