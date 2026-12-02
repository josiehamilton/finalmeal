-- Shared lists search (Phase 6, task 3, ruling R11): a flagged owner's lists are not found by anyone
-- else, even a follower (as on Discover); the owner still finds their own. Same signature and grants.

create or replace function public.search_shared_lists(p_q text, p_limit integer default 20)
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
      and (u.id = me.uid or u.trust_level <> 'flagged')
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
