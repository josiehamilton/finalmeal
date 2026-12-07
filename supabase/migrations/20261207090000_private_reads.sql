-- Phase 7, Task 1: private accounts and blocks are enforced on the tables themselves.
--
-- Until now the people and pick functions applied the privacy rules (spec 5.5), but the tables
-- were still readable by anyone with the anon key. This closes that door:
--   1. A `private` schema (not in [api] schemas, so PostgREST never exposes it) holds two tiny
--      policy helpers: private.can_see(owner) and private.not_blocked(other). Both wrap the
--      internal public._can_see / public._is_blocked with the caller's own auth.uid().
--   2. picks and pick_tags are readable only when the caller may see the owner (_can_see).
--   3. profiles: clients may read five columns (id, username, display_name, avatar_path,
--      visibility), and only when no block lies between them and the person. Every other
--      column (bio, home city, trust level, ...) goes through functions: get_my_profile for
--      your own, get_profile for others. get_profile_picks replaces the picks table read.
--   4. Personal tags are written only through create_personal_tag (the direct write policies
--      and privileges are gone).
--   5. dish_stats is not readable by clients (as a security-invoker view it would now count
--      per viewer); the definer functions that use it are unaffected.
--   6. TRUNCATE is revoked from clients on every public table (it ignores row-level security).

-- ---------------------------------------------------------------- private schema
create schema private;
grant usage on schema private to anon, authenticated;

create function private.can_see(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public._can_see((select auth.uid()), p_owner);
$$;

create function private.not_blocked(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not public._is_blocked((select auth.uid()), p_other);
$$;

revoke all on function private.can_see(uuid) from public;
revoke all on function private.not_blocked(uuid) from public;
grant execute on function private.can_see(uuid) to anon, authenticated;
grant execute on function private.not_blocked(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- picks, pick_tags
drop policy picks_select on public.picks;
create policy picks_select_visible on public.picks
  for select to anon, authenticated
  using (user_id = (select auth.uid()) or private.can_see(user_id));

-- Both subqueries run under the caller's own policies: the tag must be visible (global, or
-- the caller's personal tag) and so must the pick.
drop policy pick_tags_select on public.pick_tags;
create policy pick_tags_select_visible on public.pick_tags
  for select to anon, authenticated
  using (
    exists (select 1 from public.tags t where t.id = pick_tags.tag_id)
    and exists (select 1 from public.picks p where p.id = pick_tags.pick_id)
  );

-- ---------------------------------------------------------------- profiles
revoke select on public.profiles from anon, authenticated;
grant select (id, username, display_name, avatar_path, visibility)
  on public.profiles to anon, authenticated;

drop policy profiles_select on public.profiles;
create policy profiles_select_visible on public.profiles
  for select to anon, authenticated
  using (id = (select auth.uid()) or private.not_blocked(id));

-- The signed-in person's own full profile (no row until they have created one).
create function public.get_my_profile()
returns table (
  id uuid, username text, display_name text, bio text, avatar_path text,
  home_city_id uuid, home_city_label text, show_home_city boolean,
  visibility public.profile_visibility, onboarded_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.username::text, p.display_name, p.bio, p.avatar_path,
         p.home_city_id, p.home_place_text, p.show_home_city, p.visibility, p.onboarded_at
  from public.profiles p
  where p.id = (select auth.uid());
$$;

-- Another person's (or your own) picks: nothing unless the caller may see them. Finals by slot,
-- then honorable mentions newest first. Personal tags only for the caller's own picks.
create function public.get_profile_picks(p_user_id uuid)
returns table (
  pick_id uuid, tier public.pick_tier, slot smallint, note text, photo_path text,
  original_dish_name text, created_at timestamptz,
  dish_id uuid, dish_name text, place jsonb, tags jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select k.id, k.tier, k.slot, k.note, k.photo_path, k.original_dish_name, k.created_at,
         d.id, d.name, to_jsonb(public.mask_place(pl)),
         public._pick_tags_json(k.id, k.user_id = (select auth.uid()))
  from public.picks k
  join public.dishes d on d.id = k.dish_id
  join public.places pl on pl.id = d.place_id
  where k.user_id = p_user_id
    and public._can_see((select auth.uid()), p_user_id)
  order by (k.tier <> 'final'), k.slot, k.created_at desc, k.id;
$$;

revoke all on function public.get_my_profile() from public, anon;
revoke all on function public.get_profile_picks(uuid) from public, anon;
grant execute on function public.get_my_profile() to authenticated;
grant execute on function public.get_profile_picks(uuid) to authenticated;

-- ---------------------------------------------------------------- tags
-- create_personal_tag (security definer) is the only way to write a tag.
drop policy tags_insert_own_personal on public.tags;
drop policy tags_update_own_personal on public.tags;
drop policy tags_delete_own_personal on public.tags;
revoke insert, update, delete on public.tags from anon, authenticated;

-- ---------------------------------------------------------------- dish_stats, TRUNCATE
revoke select, insert, update, delete on public.dish_stats from anon, authenticated;

do $$
declare
  t record;
begin
  for t in
    select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  loop
    execute format('revoke truncate on public.%I from anon, authenticated', t.relname);
  end loop;
end;
$$;

-- Tables created later should not hand TRUNCATE to clients either.
alter default privileges in schema public revoke truncate on tables from anon, authenticated;
