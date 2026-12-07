begin;
create extension if not exists pgtap with schema extensions;

select plan(49);

-- Private accounts and blocks enforced on the tables themselves (Phase 7, Task 1). Runs on the dev
-- seed: Josie ...0001, Mike ...0002, Ari ...0003, Alli ...0004, Dev ...0005, Sam ...0006 (new),
-- Priya ...0007 (private, no approved follower; Josie and Sam have requested). Rolls back.

create function public.test_login(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function public.test_anon()
returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true);
$$;

-- a tag on Priya's Xiao Long Bao, so the pick_tags policy is what hides it (not the picks policy)
create temp table t_priya_pick as
  select k.id from public.picks k join public.dishes d on d.id = k.dish_id
  where k.user_id = '00000000-0000-4000-8000-000000000007' and d.name = 'Xiao Long Bao';
grant select on t_priya_pick to anon, authenticated;
insert into public.pick_tags (pick_id, tag_id)
  select (select id from t_priya_pick), t.id from public.tags t where t.slug = 'greek';

-- ===== Structure =====
select has_schema('private', 'the private schema exists');
select ok(has_schema_privilege('anon', 'private', 'usage') and has_schema_privilege('authenticated', 'private', 'usage'),
  'anon and authenticated can use the private schema');
select has_function('private', 'can_see', array['uuid'], 'private.can_see exists');
select has_function('private', 'not_blocked', array['uuid'], 'private.not_blocked exists');
select hasnt_function('public', 'can_see', 'nothing named can_see in public');
select is((select count(*)::int from information_schema.role_table_grants
   where table_schema = 'public' and privilege_type = 'TRUNCATE' and grantee in ('anon', 'authenticated')),
  0, 'no client can TRUNCATE any public table');

create table public.test_new_table (id int);
select ok(not has_table_privilege('anon', 'public.test_new_table', 'truncate')
  and not has_table_privilege('authenticated', 'public.test_new_table', 'truncate'),
  'a table created later does not give clients TRUNCATE either');

-- ===== Priya's picks =====
select test_anon();
set local role anon;
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000007'),
  0, 'anon sees none of private Priya''s picks');
select is((select count(*)::int from public.pick_tags where pick_id = (select id from t_priya_pick)),
  0, 'anon sees no pick_tags row on Priya''s pick');
reset role;

select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000007'),
  0, 'Mike sees none of Priya''s picks');
select is((select count(*)::int from public.pick_tags where pick_id = (select id from t_priya_pick)),
  0, 'Mike sees no pick_tags row on Priya''s pick');
reset role;

select test_login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000007'),
  0, 'Josie (requested only) sees none of Priya''s picks');
reset role;
select test_login('00000000-0000-4000-8000-000000000006');
set local role authenticated;
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000007'),
  0, 'Sam (requested only) sees none of Priya''s picks');
reset role;

select test_login('00000000-0000-4000-8000-000000000007');
set local role authenticated;
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000007'),
  2, 'Priya sees her own 2 picks');
select is((select count(*)::int from public.pick_tags where pick_id = (select id from t_priya_pick)),
  1, 'Priya sees the pick_tags row on her pick');
select lives_ok($$select public.respond_follow_request('00000000-0000-4000-8000-000000000001', true)$$,
  'Priya approves Josie');
reset role;

select test_login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000007'),
  2, 'after approval Josie sees Priya''s 2 picks');
reset role;

-- ===== Blocks =====
insert into public.blocks (blocker_id, blocked_id)
values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003');

select test_login('00000000-0000-4000-8000-000000000003');
set local role authenticated;
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000001'),
  0, 'the blocked person (Ari) sees none of Josie''s picks');
select is((select count(*)::int from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  0, 'the blocked person (Ari) cannot read Josie''s profile');
reset role;
select test_login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000003'),
  0, 'the blocker (Josie) sees none of Ari''s picks');
select is((select count(*)::int from public.profiles where id = '00000000-0000-4000-8000-000000000003'),
  0, 'the blocker (Josie) cannot read Ari''s profile');
reset role;
select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000001'),
  17, 'Mike still sees all 17 of Josie''s picks');
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000003'),
  4, 'Mike still sees all 4 of Ari''s picks');
select is((select count(*)::int from public.profiles where id in
    ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003')),
  2, 'Mike still reads both profiles');
reset role;
select test_login('00000000-0000-4000-8000-000000000003');
set local role authenticated;
select is((select count(*)::int from public.get_profile_picks('00000000-0000-4000-8000-000000000001')),
  0, 'across the block, get_profile_picks(Josie) as Ari is empty');
reset role;
select test_login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.get_profile_picks('00000000-0000-4000-8000-000000000003')),
  0, 'across the block, get_profile_picks(Ari) as Josie is empty');
reset role;

-- ===== Profile columns =====
select test_anon();
set local role anon;
select is((select count(*)::int from (select id, username, display_name, avatar_path, visibility from public.profiles) x),
  7, 'anon reads the five public profile columns of all 7 people');
select throws_ok($$select bio from public.profiles$$, '42501', null, 'anon cannot read bio');
select throws_ok($$select home_place_text from public.profiles$$, '42501', null, 'anon cannot read home_place_text');
select throws_ok($$select trust_level from public.profiles$$, '42501', null, 'anon cannot read trust_level');
reset role;
select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select count(*)::int from (select id, username, display_name, avatar_path, visibility from public.profiles) x),
  7, 'Mike reads the five public profile columns of all 7 people');
select throws_ok($$select bio from public.profiles$$, '42501', null, 'Mike cannot read bio directly');
select throws_ok($$select home_place_text from public.profiles$$, '42501', null, 'Mike cannot read home_place_text directly');
select throws_ok($$select trust_level from public.profiles$$, '42501', null, 'Mike cannot read trust_level');
reset role;

-- ===== get_my_profile =====
select test_login('00000000-0000-4000-8000-000000000007');
set local role authenticated;
select is((select bio || '|' || home_city_label from public.get_my_profile()),
  'Dumplings are a personality.|Vancouver, BC, Canada', 'get_my_profile returns Priya''s bio and city label');
reset role;
reset role;
-- the label is computed from the city, so it follows the city (not the stored home_place_text)
update public.cities set name = 'Vancouverx' where geoname_id = 6173331;
select test_login('00000000-0000-4000-8000-000000000007');
set local role authenticated;
select is((select home_city_label from public.get_my_profile()), 'Vancouverx, BC, Canada',
  'get_my_profile computes the label from the city');
reset role;
select test_login('00000000-0000-4000-8000-000000000006');
update public.profiles set home_city_id = null where id = '00000000-0000-4000-8000-000000000006';
set local role authenticated;
select is((select home_city_label from public.get_my_profile()), null, 'no home city gives a null label');
reset role;
select test_anon();
set local role anon;
select throws_ok($$select * from public.get_my_profile()$$, '42501', null, 'anon cannot execute get_my_profile');
reset role;

-- ===== get_profile_picks =====
select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.get_profile_picks('00000000-0000-4000-8000-000000000007')),
  0, 'get_profile_picks(Priya) as Mike is empty');
select is((select count(*)::int from public.get_profile_picks('00000000-0000-4000-8000-000000000001')),
  17, 'get_profile_picks(Josie) as Mike returns 17');
select is((select count(*)::int from public.get_profile_picks('00000000-0000-4000-8000-000000000001') g,
    jsonb_array_elements(g.tags) t where t->>'kind' = 'personal'),
  0, 'none of those tags is personal');
reset role;
select test_login('00000000-0000-4000-8000-000000000007');
set local role authenticated;
select is((select count(*)::int from public.get_profile_picks('00000000-0000-4000-8000-000000000007')),
  2, 'get_profile_picks(Priya) as Priya returns 2');
select is((select dish_name from public.get_profile_picks('00000000-0000-4000-8000-000000000007') limit 1),
  'Xiao Long Bao', 'Xiao Long Bao comes first');
reset role;
select test_login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.get_profile_picks('00000000-0000-4000-8000-000000000001') g,
    jsonb_array_elements(g.tags) t where t->>'slug' = 'late-night'), 1,
  'Josie sees her own late-night tag');
reset role;

-- ===== tags and dish_stats =====
select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select throws_ok($$insert into public.tags (kind, name, owner_id) values ('personal', 'x', '00000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'Mike cannot insert a tag directly');
select throws_ok($$update public.tags set name = 'y' where owner_id = '00000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'Mike cannot update a tag directly');
select lives_ok($$select public.create_personal_tag('x')$$, 'create_personal_tag still works');
select throws_ok($$select * from public.dish_stats$$, '42501', null, 'Mike cannot read dish_stats');
select is((select final_count from public.get_pick_detail(
    (select k.id from public.picks k join public.dishes d on d.id = k.dish_id
     where k.user_id = '00000000-0000-4000-8000-000000000001' and d.name = 'Pork Gyro'))),
  2, 'get_pick_detail still counts through dish_stats');
reset role;

select * from finish();
rollback;
