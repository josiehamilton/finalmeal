-- Shared lists (Phase 6, task 3): read live by anyone with the link, searched, saved all at once.
-- Clients cannot select other people's shared_lists rows, so every read here is a security
-- definer function that enforces visibility itself:
--   an active list opens for anyone with the link (a private owner's too); never across a block
--   in either direction; a turned-off list opens for its owner only. Everything else is
--   `list_not_found`, the same answer as a list that does not exist.

-- ---------------------------------------------------------------- visibility
create function public._visible_list(p_viewer uuid, p_slug text)
returns public.shared_lists
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.shared_lists;
begin
  if p_slug is null or char_length(p_slug) < 1 or char_length(p_slug) > 100 then
    raise exception 'list_not_found';
  end if;
  select l.* into r
  from public.shared_lists l
  where l.slug operator(extensions.=) p_slug::extensions.citext;
  if r.id is null
     or not (r.is_active or r.owner_id is not distinct from p_viewer)
     or public._is_blocked(p_viewer, r.owner_id) then
    raise exception 'list_not_found';
  end if;
  return r;
end;
$$;

-- ---------------------------------------------------------------- the list
-- filter only for the owner; viewer_follow_state null for anon and for the owner.
create function public.get_shared_list(p_slug text)
returns table (
  id uuid,
  slug text,
  title text,
  note text,
  filter jsonb,
  is_active boolean,
  updated_at timestamptz,
  owner_id uuid,
  owner_username text,
  owner_display_name text,
  owner_avatar_path text,
  owner_is_private boolean,
  pick_count integer,
  place_count integer,
  final_count integer,
  honorable_count integer,
  viewer_is_owner boolean,
  viewer_follow_state text
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select (select auth.uid()) as uid),
  l as (select * from public._visible_list((select uid from me), p_slug))
  select
    l.id, l.slug::text, l.title, l.note,
    case when l.owner_id is not distinct from me.uid then l.filter end,
    l.is_active,
    greatest(l.updated_at, c.last_change),
    u.id, u.username::text, u.display_name, u.avatar_path, (u.visibility = 'private'),
    c.pick_count, c.place_count, c.final_count, c.honorable_count,
    (l.owner_id is not distinct from me.uid),
    case when me.uid is null or l.owner_id = me.uid then null
         else coalesce(f.status::text, 'none') end
  from l
  cross join me
  join public.profiles u on u.id = l.owner_id
  cross join lateral public._list_counts(l.owner_id, l.filter) c
  left join public.follows f on f.follower_id = me.uid and f.followee_id = l.owner_id;
$$;

-- ---------------------------------------------------------------- the picks
-- Final by slot, then Honorable newest first, then grouped by place in first-appearance order;
-- at most 500. Global tags only, no note, place through mask_place.
create function public.get_shared_list_picks(p_slug text)
returns table (
  pick_id uuid,
  tier public.pick_tier,
  slot smallint,
  note text,
  photo_path text,
  original_dish_name text,
  created_at timestamptz,
  dish_id uuid,
  dish_name text,
  place jsonb,
  tags jsonb,
  can_open boolean,
  saved boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select (select auth.uid()) as uid),
  l as (select * from public._visible_list((select uid from me), p_slug)),
  ranked as (
    select k.id as kid, d.place_id,
           row_number() over (order by (k.tier <> 'final'), k.slot nulls last, k.created_at desc, k.id) as rn
    from l
    cross join lateral public._list_pick_ids(l.owner_id, l.filter) x(id)
    join public.picks k on k.id = x.id
    join public.dishes d on d.id = k.dish_id
  ),
  grouped as (
    select r.*, min(r.rn) over (partition by r.place_id) as place_first
    from ranked r
  )
  select
    k.id, k.tier, k.slot, null::text, k.photo_path, k.original_dish_name, k.created_at,
    d.id, d.name, to_jsonb(public.mask_place(pl)), public._pick_tags_json(k.id, false),
    public._can_see((select uid from me), k.user_id),
    exists (select 1 from public.saves s where s.user_id = (select uid from me) and s.dish_id = d.id)
  from grouped g
  join public.picks k on k.id = g.kid
  join public.dishes d on d.id = k.dish_id
  join public.places pl on pl.id = d.place_id
  order by g.place_first, g.rn
  limit 500;
$$;

-- ---------------------------------------------------------------- search
-- Active lists with at least one pick whose owner is public and is trusted, the viewer, or
-- someone the viewer follows actively; never across a block. Title match on the dish-name
-- normal form: starts with, a word starts with, then trigram.
create function public.search_shared_lists(p_q text, p_limit integer default 20)
returns table (slug text, title text, owner_id uuid, owner_username text, pick_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select (select auth.uid()) as uid,
           public.normalize_dish_name(coalesce(p_q, '')) as key
  ),
  cand as (
    select l.id, l.owner_id, l.filter, l.slug, l.title, u.username,
           case when left(nk.k, char_length(me.key)) = me.key then 1
                when strpos(' ' || nk.k, ' ' || me.key) > 0 then 2
                else 3 end as match_tier,
           extensions.similarity(nk.k, me.key) as sim
    from me
    join public.shared_lists l on l.is_active
    cross join lateral (select public.normalize_dish_name(l.title) as k) nk
    join public.profiles u on u.id = l.owner_id
    where me.key <> ''
      and u.visibility = 'public'
      and (u.trust_level = 'trusted'
           or u.id = me.uid
           or exists (select 1 from public.follows f
                      where f.follower_id = me.uid and f.followee_id = u.id and f.status = 'active'))
      and not public._is_blocked(me.uid, u.id)
      and (left(nk.k, char_length(me.key)) = me.key
           or strpos(' ' || nk.k, ' ' || me.key) > 0
           or nk.k operator(extensions.%) me.key)
    order by match_tier, sim desc, l.id
    limit 200
  )
  select c.slug::text, c.title, c.owner_id, c.username::text, n.pick_count
  from cand c
  cross join lateral public._list_counts(c.owner_id, c.filter) n
  where n.pick_count > 0
  order by c.match_tier, n.pick_count desc, c.title, c.id
  limit least(greatest(coalesce(p_limit, 20), 0), 20);
$$;

-- ---------------------------------------------------------------- save all
-- Saves every listed dish the caller has not saved, via the owner's pick. The owner gets 0. One
-- advisory lock per person, the same key as save_dish, so the two cannot race. No saved_pick
-- activities; one saved_from_list when anything was saved.
create function public.save_list(p_slug text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_list public.shared_lists;
  v_n integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'profile_not_found';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('save_dish:' || v_uid::text, 0));

  v_list := public._visible_list(v_uid, p_slug);
  if v_list.owner_id = v_uid then
    return 0;
  end if;

  with todo as (
    select distinct on (k.dish_id) k.dish_id, k.id as pick_id
    from public._list_pick_ids(v_list.owner_id, v_list.filter) x(id)
    join public.picks k on k.id = x.id
    join public.dishes d on d.id = k.dish_id and d.merged_into_id is null
    where not exists (select 1 from public.saves s where s.user_id = v_uid and s.dish_id = k.dish_id)
    order by k.dish_id, k.created_at, k.id
  ),
  ins as (
    insert into public.saves (user_id, dish_id, via_pick_id, via_user_id)
    select v_uid, t.dish_id, t.pick_id, v_list.owner_id from todo t
    returning 1
  )
  select count(*)::integer into v_n from ins;

  if v_n > 0 then
    insert into public.activities (actor_id, type, list_id)
    values (v_uid, 'saved_from_list', v_list.id);
  end if;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------- Activity: the list's slug
drop function public.get_my_notifications(timestamptz, integer);
create function public.get_my_notifications(
  p_before timestamptz default null, p_limit integer default 20
)
returns table (
  id uuid, created_at timestamptz, read_at timestamptz, type public.activity_type,
  actor_id uuid, actor_username text, actor_display_name text, actor_avatar_path text,
  pick_id uuid, dish_name text, photo_path text, other_dish_name text, list_title text,
  viewer_follow text, request_pending boolean, list_slug text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    n.id, n.created_at, n.read_at, a.type,
    p.id, p.username::text, p.display_name, p.avatar_path,
    a.pick_id, d.name, k.photo_path, od.name, l.title,
    coalesce(vf.status::text, 'none'),
    a.type = 'follow_requested' and exists (
      select 1 from public.follows f
      where f.follower_id = a.actor_id and f.followee_id = me.uid and f.status = 'requested'),
    l.slug::text
  from (select (select auth.uid()) as uid) me
  join public.notifications n on n.user_id = me.uid
  join public.activities a on a.id = n.activity_id
  join public.profiles p on p.id = a.actor_id
  left join public.picks k on k.id = a.pick_id
  left join public.dishes d on d.id = k.dish_id
  left join public.picks ko on ko.id = a.other_pick_id
  left join public.dishes od on od.id = ko.dish_id
  left join public.shared_lists l on l.id = a.list_id
  left join public.follows vf on vf.follower_id = me.uid and vf.followee_id = a.actor_id
  where not public._is_blocked(me.uid, a.actor_id)
    and (a.type not in ('dethroned', 'added_final', 'promoted') or public._can_see(me.uid, a.actor_id))
    and (p_before is null or n.created_at < p_before)
  order by n.created_at desc, n.id desc
  limit least(greatest(coalesce(p_limit, 20), 0), 50);
$$;

-- ---------------------------------------------------------------- grants
revoke all on function public._visible_list(uuid, text) from public, anon, authenticated;
revoke all on function public.get_shared_list(text) from public;
revoke all on function public.get_shared_list_picks(text) from public;
revoke all on function public.search_shared_lists(text, integer) from public, anon;
revoke all on function public.save_list(text) from public, anon;
revoke all on function public.get_my_notifications(timestamptz, integer) from public, anon;
grant execute on function public.get_shared_list(text) to anon, authenticated;
grant execute on function public.get_shared_list_picks(text) to anon, authenticated;
grant execute on function public.search_shared_lists(text, integer) to authenticated;
grant execute on function public.save_list(text) to authenticated;
grant execute on function public.get_my_notifications(timestamptz, integer) to authenticated;
