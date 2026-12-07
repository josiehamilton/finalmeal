begin;
create extension if not exists pgtap with schema extensions;

select plan(90);

-- Start from an empty database: the dev seed is deleted here and comes back
-- when this transaction rolls back.
delete from auth.users;
delete from public.places;
delete from public.tags;

-- Fixtures (inserted as the superuser, so RLS does not apply yet).
-- Users: A = ...0a, B = ...0b, C = ...0c.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
insert into public.profiles (id, username, display_name) values
  ('00000000-0000-0000-0000-00000000000a', 'user_a', 'Alice'),
  ('00000000-0000-0000-0000-00000000000b', 'user_b', 'Bob'),
  ('00000000-0000-0000-0000-00000000000c', 'user_c', 'Carol');
insert into public.places (id, source, name, city, country, location) values
  ('10000000-0000-0000-0000-000000000001', 'custom', 'Marutama', 'Vancouver', 'CA',
   'SRID=4326;POINT(-123.1 49.28)');
insert into public.dishes (id, place_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Ramen 1'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Ramen 2');
insert into public.picks (id, user_id, dish_id, tier, note, original_dish_name) values
  ('30000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a',
   '20000000-0000-0000-0000-000000000001', 'honorable', 'original note', 'Ramen 1'),
  ('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b',
   '20000000-0000-0000-0000-000000000002', 'honorable', 'bob note', 'Ramen 2');
insert into public.tags (id, kind, name, slug, owner_id) values
  ('40000000-0000-0000-0000-000000000001', 'food_type', 'Ramen', 'ramen', null),
  ('40000000-0000-0000-0000-00000000000a', 'personal', 'Alice spot', 'alice-spot',
   '00000000-0000-0000-0000-00000000000a'),
  ('40000000-0000-0000-0000-00000000000b', 'personal', 'Bob spot', 'bob-spot',
   '00000000-0000-0000-0000-00000000000b');
insert into public.pick_tags (pick_id, tag_id) values
  ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a');
insert into public.follows (follower_id, followee_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c');
insert into public.saves (user_id, dish_id) values
  ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001');
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c');
insert into public.push_tokens (user_id, expo_token) values
  ('00000000-0000-0000-0000-00000000000a', 'ExponentPushToken[a]');
insert into public.device_attestations (user_id, platform, result) values
  ('00000000-0000-0000-0000-00000000000a', 'ios', 'passed');
insert into public.shared_lists (id, owner_id, slug, title, is_active) values
  ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a',
   'a-active', 'Active list', true),
  ('50000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a',
   'a-inactive', 'Inactive list', false);
insert into public.activities (id, actor_id, type, pick_id) values
  ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a',
   'added_honorable', '30000000-0000-0000-0000-00000000000a');
insert into public.notifications (id, user_id, activity_id) values
  ('70000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a',
   '60000000-0000-0000-0000-000000000001'),
  ('70000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b',
   '60000000-0000-0000-0000-000000000001');
insert into public.reports (reporter_id, target_type, target_id, reason, details) values
  ('00000000-0000-0000-0000-00000000000c', 'pick', '30000000-0000-0000-0000-00000000000a', 'spam', 'seed report');

-- ===== Signed out (anon) =====
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is((select count(*)::int from public.places), 1, 'anon can read places');
select is((select count(*)::int from public.dishes), 2, 'anon can read dishes');
select is((select count(*)::int from public.profiles), 3, 'anon can read profiles');
select is((select count(*)::int from public.picks), 2, 'anon can read picks');
select throws_ok($$
  insert into public.picks (user_id, dish_id, tier, original_dish_name)
  values ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000002', 'honorable', 'x')
$$, '42501', null, 'anon cannot insert a pick');
select throws_ok($$
  insert into public.places (source, name, city, country, location)
  values ('custom', 'Nope', 'Vancouver', 'CA', 'SRID=4326;POINT(-123.1 49.28)')
$$, '42501', null, 'anon cannot insert a place');
select is((select count(*)::int from public.tags where id = '40000000-0000-0000-0000-00000000000a'),
  0, 'anon cannot see A''s personal tag');
select is((select count(*)::int from public.tags where id = '40000000-0000-0000-0000-000000000001'),
  1, 'anon can see a global tag');
select is((select count(*)::int from public.pick_tags where tag_id = '40000000-0000-0000-0000-00000000000a'),
  0, 'anon cannot see the pick_tags row for A''s personal tag');
select is((select count(*)::int from public.pick_tags where tag_id = '40000000-0000-0000-0000-000000000001'),
  1, 'anon can see the pick_tags row for a global tag');
select throws_ok($$select count(*) from public.shared_lists$$, '42501', null,
  'anon cannot read shared_lists at all (lists are read through functions)');
select is((select count(*)::int from public.follows), 0, 'anon cannot see follows');
select is((select count(*)::int from public.activities), 0, 'anon cannot see activities');
select is((select count(*)::int from public.notifications), 0, 'anon cannot see notifications');
select is((select count(*)::int from public.saves), 0, 'anon cannot see saves');
select throws_ok($$select count(*) from public.reports$$, '42501', null, 'anon cannot read reports');

-- ===== Signed in as B =====
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

-- Reads
select is((select count(*)::int from public.tags where id = '40000000-0000-0000-0000-00000000000a'),
  0, 'B cannot see A''s personal tag');
select is((select count(*)::int from public.tags where id = '40000000-0000-0000-0000-00000000000b'),
  1, 'B can see B''s own personal tag');
select is((select count(*)::int from public.pick_tags where tag_id = '40000000-0000-0000-0000-00000000000a'),
  0, 'B cannot see the pick_tags row for A''s personal tag');
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-00000000000a'),
  0, 'B sees 0 of A''s notifications');
select is((select count(*)::int from public.notifications), 1, 'B sees only B''s own notification');
select is((select count(*)::int from public.shared_lists where slug = 'a-inactive'),
  0, 'B cannot see A''s inactive shared list');
select is((select count(*)::int from public.shared_lists where slug = 'a-active'),
  0, 'B cannot read A''s active shared list directly (it is read through functions)');
-- Phase 4: activities are readable only by their actor, and a follow row only by the two
-- people in it (feeds, counts and lists come from functions). The seeded activity is A's and
-- the seeded follow rows are A->B and A->C, so B sees no activity and one follow row.
select is((select count(*)::int from public.activities), 0, 'B cannot read A''s activities (activities_select_own)');
select is((select count(*)::int from public.follows), 1, 'B sees only the follow row B is in (A follows B; follows_select_own)');
select is((select count(*)::int from public.saves), 0, 'B cannot see A''s saves');
select is((select count(*)::int from public.blocks), 0, 'B cannot see A''s blocks');
select is((select count(*)::int from public.push_tokens), 0, 'B cannot see A''s push tokens');
select is((select count(*)::int from public.device_attestations), 0, 'B cannot see A''s attestations');
select throws_ok($$select count(*) from public.reports$$, '42501', null, 'B cannot read reports');

-- Writes against A's rows touch nothing (checked from A's side further down)
-- Phase 3 closed direct writes to picks and pick_tags (the pick functions are the only way in),
-- so these are refused outright instead of quietly matching zero rows.
select throws_ok($$update public.picks set note = 'hijacked' where id = '30000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'B cannot update A''s pick (no direct picks writes)');
select throws_ok($$delete from public.picks where id = '30000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'B cannot delete A''s pick (no direct picks writes)');
select throws_ok($$update public.shared_lists set title = 'hijacked' where id = '50000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'B cannot update A''s list (no direct shared_lists writes)');
select lives_ok($$update public.profiles set display_name = 'hijacked' where id = '00000000-0000-0000-0000-00000000000a'$$,
  'B''s update of A''s profile runs without error (and affects 0 rows)');
-- Phase 4 closed direct writes to follows (follow_user / unfollow_user / respond_follow_request
-- are the only way in), so this is refused outright instead of quietly matching zero rows.
select throws_ok($$delete from public.follows where follower_id = '00000000-0000-0000-0000-00000000000a' and followee_id = '00000000-0000-0000-0000-00000000000c'$$,
  '42501', null, 'B cannot delete a follow between A and C (no direct follows writes)');

-- Rejected writes
select throws_ok($$
  insert into public.picks (user_id, dish_id, tier, original_dish_name)
  values ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000002', 'honorable', 'x')
$$, '42501', null, 'B cannot insert a pick for A');
select throws_ok($$
  insert into public.pick_tags (pick_id, tag_id)
  values ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000001')
$$, '42501', null, 'B cannot tag A''s pick');
select throws_ok($$
  insert into public.profiles (id, username, display_name)
  values ('00000000-0000-0000-0000-0000000000dd', 'user_d', 'Dave')
$$, '42501', null, 'B cannot create a profile for someone else');
select throws_ok($$
  insert into public.follows (follower_id, followee_id)
  values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')
$$, '42501', null, 'B cannot make A follow B');
select throws_ok($$
  insert into public.activities (actor_id, type)
  values ('00000000-0000-0000-0000-00000000000b', 'followed')
$$, '42501', null, 'activities have no direct writes');
select throws_ok($$
  insert into public.dishes (place_id, name)
  values ('10000000-0000-0000-0000-000000000001', 'Nope')
$$, '42501', null, 'dishes have no direct writes');
select throws_ok($$
  update public.notifications set user_id = '00000000-0000-0000-0000-00000000000a'
  where id = '70000000-0000-0000-0000-00000000000b'
$$, '42501', null, 'B cannot hand B''s notification to A');
-- Phase 4: read_at changes only through mark_notifications_read.
select throws_ok($$update public.notifications set read_at = now() where id = '70000000-0000-0000-0000-00000000000b'$$,
  '42501', null, 'B cannot update B''s own notification directly either');

-- Follows: no direct deletes any more, not even by a party (use unfollow_user, or
-- respond_follow_request to decline)
select throws_ok($$delete from public.follows where followee_id = '00000000-0000-0000-0000-00000000000b'$$,
  '42501', null, 'B cannot delete a follow where B is the followee (no direct follows writes)');

-- ===== Back to the superuser, before A acts: what B's attempts really did =====
reset role;

select is((select note from public.picks where id = '30000000-0000-0000-0000-00000000000a'),
  'original note', 'B''s update of A''s pick changed nothing');
select is((select count(*)::int from public.picks where id = '30000000-0000-0000-0000-00000000000a'),
  1, 'B''s delete of A''s pick removed nothing');
select is((select title from public.shared_lists where id = '50000000-0000-0000-0000-000000000001'),
  'Active list', 'B''s update of A''s list changed nothing');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'Alice', 'B''s update of A''s profile changed nothing');
select is((select count(*)::int from public.follows
   where follower_id = '00000000-0000-0000-0000-00000000000a' and followee_id = '00000000-0000-0000-0000-00000000000c'),
  1, 'B''s delete of the follow between A and C removed nothing');
select is((select count(*)::int from public.follows
   where follower_id = '00000000-0000-0000-0000-00000000000a' and followee_id = '00000000-0000-0000-0000-00000000000b'),
  1, 'B''s refused delete left the follow where B is the followee');
select is((select read_at from public.notifications where id = '70000000-0000-0000-0000-00000000000b'),
  null, 'B''s refused read_at update changed nothing');

-- ===== Signed in as A =====
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- Reads
select is((select count(*)::int from public.tags where id = '40000000-0000-0000-0000-00000000000a'),
  1, 'A can see A''s personal tag');
select is((select count(*)::int from public.tags where id = '40000000-0000-0000-0000-00000000000b'),
  0, 'A cannot see B''s personal tag');
select is((select count(*)::int from public.pick_tags where tag_id = '40000000-0000-0000-0000-00000000000a'),
  1, 'A can see the pick_tags row for A''s personal tag');
select is((select count(*)::int from public.notifications), 1, 'A sees only A''s notification');
select is((select count(*)::int from public.shared_lists where slug = 'a-inactive'),
  1, 'A can see A''s inactive shared list');
select is((select count(*)::int from public.saves), 1, 'A sees A''s saves');
select is((select count(*)::int from public.blocks), 1, 'A sees A''s blocks');
select throws_ok($$insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')$$,
  '42501', null, 'A cannot insert a block directly (use block_user)');
select throws_ok($$delete from public.blocks where blocker_id = '00000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'A cannot delete a block directly (use unblock_user)');
select is((select count(*)::int from public.push_tokens), 1, 'A sees A''s push tokens');
select is((select count(*)::int from public.device_attestations), 1, 'A sees A''s attestations');

-- Reports are filed only through report_content: no direct reads or writes
select throws_ok($$
  insert into public.reports (reporter_id, target_type, target_id, reason)
  values ('00000000-0000-0000-0000-00000000000a', 'pick', '30000000-0000-0000-0000-00000000000b', 'spam')
$$, '42501', null, 'A cannot file a report by inserting directly');
select throws_ok($$select count(*) from public.reports$$, '42501', null, 'A cannot read reports back, even their own');
select throws_ok($$
  insert into public.reports (reporter_id, target_type, target_id, reason)
  values ('00000000-0000-0000-0000-00000000000b', 'pick', '30000000-0000-0000-0000-00000000000b', 'spam')
$$, '42501', null, 'A cannot file a report as B directly either');

-- Ownership cannot be transferred
select throws_ok($$update public.picks set user_id = '00000000-0000-0000-0000-00000000000b' where id = '30000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'A cannot move a pick to B');
select throws_ok($$update public.tags set owner_id = '00000000-0000-0000-0000-00000000000b' where id = '40000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'A cannot move a personal tag to B');
select throws_ok($$update public.shared_lists set owner_id = '00000000-0000-0000-0000-00000000000b' where id = '50000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'A cannot move a shared list to B');
select throws_ok($$insert into public.shared_lists (owner_id, slug, title) values ('00000000-0000-0000-0000-00000000000a', 'a-direct', 'Direct')$$,
  '42501', null, 'A cannot insert a list directly (use share_list)');
select throws_ok($$delete from public.shared_lists where id = '50000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'A cannot delete a list directly');
select throws_ok($$update public.profiles set id = '00000000-0000-0000-0000-00000000000b' where id = '00000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'A cannot repoint a profile at B');
select throws_ok($$update public.saves set user_id = '00000000-0000-0000-0000-00000000000b' where user_id = '00000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'A cannot move a save to B');

-- Tags: only own personal tags are writable
select throws_ok($$insert into public.tags (kind, name, slug) values ('food_type', 'Pizza', 'pizza')$$,
  '42501', null, 'A cannot create a global tag');
select throws_ok($$
  insert into public.tags (kind, name, slug, owner_id)
  values ('personal', 'Sneaky', 'sneaky', '00000000-0000-0000-0000-00000000000b')
$$, '42501', null, 'A cannot create a personal tag owned by B');
select throws_ok($$
  insert into public.tags (kind, name, slug, owner_id)
  values ('personal', 'Date night', 'date-night', '00000000-0000-0000-0000-00000000000a')
$$, '42501', null, 'A cannot write a tag directly, not even their own (create_personal_tag is the only door)');
select throws_ok($$update public.tags set is_featured = true where id = '40000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'A cannot update a tag directly');

-- pick_tags on own picks
-- Tagging goes through add_pick / update_pick since Phase 3; a direct write is refused.
select throws_ok($$
  insert into public.pick_tags (pick_id, tag_id)
  select '30000000-0000-0000-0000-00000000000a', id from public.tags where slug = 'date-night'
$$, '42501', null, 'A cannot tag A''s own pick directly (use add_pick / update_pick)');
select throws_ok($$
  delete from public.pick_tags where tag_id = '40000000-0000-0000-0000-00000000000a'
$$, '42501', null, 'A cannot untag A''s own pick directly (use update_pick)');

-- Own picks, lists, follows
select throws_ok($$update public.picks set note = 'edited by A' where id = '30000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'A cannot edit A''s own pick directly (use update_pick)');
select throws_ok($$update public.shared_lists set title = 'Renamed' where id = '50000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'A cannot edit A''s own list directly (use update_shared_list)');
select throws_ok($$
  insert into public.follows (follower_id, followee_id)
  values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')
$$, '42501', null, 'A cannot follow B directly (use follow_user)');
select throws_ok($$delete from public.follows where follower_id = '00000000-0000-0000-0000-00000000000a' and followee_id = '00000000-0000-0000-0000-00000000000c'$$,
  '42501', null, 'A cannot delete a follow directly (use unfollow_user)');
select is((select count(*)::int from public.activities), 1, 'A reads A''s own activity');
select throws_ok($$
  insert into public.device_attestations (user_id, platform, result)
  values ('00000000-0000-0000-0000-00000000000a', 'ios', 'passed')
$$, '42501', null, 'users cannot write their own attestations');

-- ===== Back to the superuser, after A acts =====
reset role;

select is((select note from public.picks where id = '30000000-0000-0000-0000-00000000000a'),
  'original note', 'A''s direct edit of A''s pick was refused, so the note is unchanged');
select is((select count(*)::int from public.pick_tags where pick_id = '30000000-0000-0000-0000-00000000000a'),
  2, 'A''s direct tag changes were refused, so the pick still has its two tags');
select is((select title from public.shared_lists where id = '50000000-0000-0000-0000-000000000001'),
  'Active list', 'A''s direct rename of A''s list was refused, so the title is unchanged');
select is((select is_featured from public.tags where id = '40000000-0000-0000-0000-000000000001'),
  false, 'A''s update of a global tag changed nothing');
select is((select count(*)::int from public.follows where followee_id = '00000000-0000-0000-0000-00000000000b'
   and follower_id = '00000000-0000-0000-0000-00000000000a'), 1,
  'A''s follow of B is still there (direct writes were refused)');
select is((select count(*)::int from public.follows where followee_id = '00000000-0000-0000-0000-00000000000c'), 1,
  'A''s refused delete left the follow of C');

select * from finish();
rollback;
