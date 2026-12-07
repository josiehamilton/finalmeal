-- Phase 7, Task 1 minor fix: get_my_profile computes the home city label from the city
-- (public.city_label) instead of returning the stored profiles.home_place_text, so it can never
-- disagree with the city row. Same output shape and grants as before.
create or replace function public.get_my_profile()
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
         p.home_city_id, case when c.id is null then null else public.city_label(c) end, p.show_home_city, p.visibility, p.onboarded_at
  from public.profiles p
  left join public.cities c on c.id = p.home_city_id
  where p.id = (select auth.uid());
$$;

revoke all on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;
