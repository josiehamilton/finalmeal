-- Launch hygiene (Phase 8, Task 1).
-- 1. Shared-list search was a sequential scan that normalised every title per query. The normalised
--    title now lives in shared_lists.search_key (kept in step by a trigger, trigram-indexed), and
--    search_shared_lists filters on it with indexable forms. Same signature, grants, ranking and
--    visibility rules as 20261126100500. The query is cut to 100 characters before it is normalised.
-- 2. Places that a later Overture release no longer has are closed: places.last_seen_release records the
--    release that last kept each row, and mark_missing_places_closed (service_role only) closes the rest.

-- ---------------------------------------------------------------- list search key
alter table public.shared_lists add column search_key text not null default '';

create function public.shared_lists_set_search_key()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_key := public.normalize_dish_name(new.title);
  return new;
end;
$$;

-- Backfill without touching updated_at or the slug history.
alter table public.shared_lists disable trigger user;
update public.shared_lists set search_key = public.normalize_dish_name(title);
alter table public.shared_lists enable trigger user;

create trigger shared_lists_set_search_key before insert or update on public.shared_lists
  for each row execute function public.shared_lists_set_search_key();

create index shared_lists_search_key_trgm on public.shared_lists using gin (search_key extensions.gin_trgm_ops);

create or replace function public.search_shared_lists(p_q text, p_limit integer default 20)
returns table (slug text, title text, owner_id uuid, owner_username text, pick_count integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_key text := public.normalize_dish_name(left(coalesce(p_q, ''), 100));
begin
  if v_key = '' then
    return;
  end if;
  return query
  with cand as (
    select l.id as lid, l.owner_id as lowner, l.filter as lfilter, l.slug as lslug, l.title as ltitle,
           u.username as uname,
           case when left(l.search_key, char_length(v_key)) = v_key then 1
                when strpos(' ' || l.search_key, ' ' || v_key) > 0 then 2
                else 3 end as match_tier,
           extensions.similarity(l.search_key, v_key) as sim
    from public.shared_lists l
    join public.profiles u on u.id = l.owner_id
    where l.is_active
      and u.visibility = 'public'
      and (u.id = v_uid or u.trust_level <> 'flagged')
      and (u.trust_level = 'trusted'
           or u.id = v_uid
           or exists (select 1 from public.follows f
                      where f.follower_id = v_uid and f.followee_id = u.id and f.status = 'active'))
      and not public._is_blocked(v_uid, u.id)
      and ((l.search_key like '%' || v_key || '%'
            and (left(l.search_key, char_length(v_key)) = v_key
                 or strpos(' ' || l.search_key, ' ' || v_key) > 0))
           or l.search_key operator(extensions.%) v_key)
    order by match_tier, sim desc, l.id
    limit 200
  )
  select c.lslug::text, c.ltitle, c.lowner, c.uname::text, n.pick_count
  from cand c
  cross join lateral public._list_counts(c.lowner, c.lfilter) n
  where n.pick_count > 0
  order by c.match_tier, n.pick_count desc, c.ltitle, c.lid
  limit least(greatest(coalesce(p_limit, 20), 0), 20);
end;
$$;

-- ---------------------------------------------------------------- closing dropped places
alter table public.places add column last_seen_release text;

create function public.mark_missing_places_closed(
  p_release text,
  p_release_date date,
  p_xmin double precision,
  p_ymin double precision,
  p_xmax double precision,
  p_ymax double precision
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  update public.places p
  set closed_at = p_release_date
  where p.source = 'overture'
    and p.closed_at is null
    and (p.last_seen_release is null or p.last_seen_release <> p_release)
    and extensions.st_x(p.location::extensions.geometry) between p_xmin and p_xmax
    and extensions.st_y(p.location::extensions.geometry) between p_ymin and p_ymax;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.mark_missing_places_closed(text, date, double precision, double precision, double precision, double precision) from public, anon, authenticated;
grant execute on function public.mark_missing_places_closed(text, date, double precision, double precision, double precision, double precision) to service_role;
