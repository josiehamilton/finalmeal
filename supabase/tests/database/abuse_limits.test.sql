begin;
create extension if not exists pgtap with schema extensions;

select plan(57);

-- Abuse limits, push throttles and quiet flagged accounts (Phase 7, Task 5). Runs on the dev seed:
-- Josie ...0001, Mike ...0002, Sam ...0006, Priya ...0007 (private; Sam has a pending request).
-- Rolls back. The fan-out is a deferred constraint trigger, so each action is followed by
-- `set constraints all immediate; set constraints all deferred;`.

create function public.test_login(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

create function public.t_user(p_name text) returns uuid
language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    p_name || '@example.com', now(), '{}', '{}', now(), now(), '', '', '', '');
  insert into public.profiles (id, username, display_name, created_at)
  values (v_id, p_name, p_name, now() - interval '10 days');
  return v_id;
end;
$$;

create function public.t_pushes(p_uid uuid, p_type public.activity_type) returns integer
language sql as $$
  select count(*)::int from public.push_outbox o join public.activities a on a.id = o.activity_id
  where o.user_id = p_uid and a.type = p_type;
$$;
create function public.t_notes(p_uid uuid, p_type public.activity_type) returns integer
language sql as $$
  select count(*)::int from public.notifications n join public.activities a on a.id = n.activity_id
  where n.user_id = p_uid and a.type = p_type;
$$;

create temp table u as select
  public.t_user('abuse_a') as a, public.t_user('abuse_b') as b, public.t_user('abuse_c') as c,
  public.t_user('abuse_d') as d, public.t_user('abuse_e') as e;
grant select on u to authenticated, service_role;
create temp table pl as select place_id as id from public.dishes where name = 'Pork Gyro' limit 1;
grant select on pl to authenticated;

-- ===== Structure =====
select has_column('public', 'dishes', 'created_by', 'dishes.created_by exists');
select ok(not has_column_privilege('authenticated', 'public.dishes', 'created_by', 'select'),
  'clients cannot read dishes.created_by');
select ok(not has_column_privilege('anon', 'public.dishes', 'created_by', 'select'),
  'anon cannot read dishes.created_by');
select ok(has_column_privilege('authenticated', 'public.dishes', 'name_key', 'select'),
  'clients can still read the other dishes columns');
select has_table('public', 'list_save_push_log', 'list_save_push_log exists');
select ok(not has_table_privilege('authenticated', 'public.list_save_push_log', 'select'),
  'clients cannot read list_save_push_log');

select hasnt_function('public', '_folder_object_count', 'the leaky public count helper is gone');
select has_function('private', 'my_folder_object_count', array['text'], 'private.my_folder_object_count(bucket) exists');
select ok(has_function_privilege('authenticated', 'private.my_folder_object_count(text)', 'execute'),
  'signed-in people can run it (the policies need it)');
select ok(not has_function_privilege('anon', 'private.my_folder_object_count(text)', 'execute'),
  'anon cannot');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like '%folder%count%'), 0,
  'no public function counts a folder for a given person');

-- ===== Dish limit: 50 new dishes per 24 hours =====
set local role authenticated;
select public.test_login((select a from u));
select is((select count(*)::int from (
  select public.add_pick((select id from pl), null, 'Limit Dish ' || md5(i::text), 'honorable')
  from generate_series(1, 50) i) q), 50, 'a fresh person adds 50 picks with new dish names');
select throws_ok($$ select public.add_pick((select id from pl), null, 'Limit Dish extra zebra', 'honorable') $$,
  'P0001', 'dish_limit', 'the 51st new dish is refused with dish_limit');
select is((select count(*)::int from public.picks where user_id = (select a from u)), 50,
  'and nothing was written');
select lives_ok($$ select public.add_pick((select id from pl), null, 'Pork Gyro', 'honorable') $$,
  'picking an existing dish still works at the limit');
reset role;
select is((select count(*)::int from public.dishes where created_by = (select a from u)), 50,
  'the 50 new dishes are credited to the person');
select is((select created_by from public.dishes where name = 'Pork Gyro' limit 1), null,
  'an old dish has no creator');
update public.dishes set created_at = now() - interval '25 hours' where created_by = (select a from u);
set local role authenticated;
select public.test_login((select a from u));
select lives_ok($$ select public.add_pick((select id from pl), null, 'Limit Dish extra zebra', 'honorable') $$,
  'after 24 hours a new dish works again');
reset role;

-- ===== Tag limits =====
create temp table gt as
  select array_agg(id order by slug) as ids from (select id, slug from public.tags where owner_id is null limit 11) q;
grant select on gt to authenticated;
select is(cardinality((select ids from gt)), 11, 'the seed has at least 11 global tags');

set local role authenticated;
select public.test_login((select b from u));
select throws_ok($$ select public.add_pick((select id from pl), null, 'Tag Dish One', 'honorable',
  null, (select ids from gt), '{}') $$, 'P0001', 'too_many_tags', '11 global tag ids raise too_many_tags');
select lives_ok($$ select public.add_pick((select id from pl), null, 'Tag Dish One', 'honorable',
  null, (select ids[1:10] from gt), '{}') $$, '10 global tag ids work');
select throws_ok($$ select public.add_pick((select id from pl), null, 'Tag Dish Two', 'honorable',
  null, '{}', array['t1','t2','t3','t4','t5','t6','t7','t8','t9','t10','t11']) $$,
  'P0001', 'too_many_tags', '11 personal tag names raise too_many_tags');
select lives_ok($$ select public.add_pick((select id from pl), null, 'Tag Dish Two', 'honorable',
  null, '{}', array['t1','t2','t3','t4','t5','t6','t7','t8','t9','t10']) $$, '10 personal tag names work');
select lives_ok($$ select public.add_pick((select id from pl), null, 'Tag Dish Three', 'honorable',
  null, (select ids[1:2] || ids[1:2] from gt), array['A','a',' a ','b','c','d','e','f','g','h','i','j','j']) $$,
  'repeats and case variants are de-duplicated before counting');
select lives_ok($$ select public.add_pick((select id from pl), null, 'Tag Dish Four', 'honorable',
  null, '{}', array['Late Night','late-night','late night','a b','a-b','c','d','e','f','g','h','i','j']) $$,
  '13 names that slug to 10 distinct tags are accepted');
select throws_ok($$ select public.update_pick(
  (select k.id from public.picks k join public.dishes d on d.id = k.dish_id
   where k.user_id = (select b from u) and d.name = 'Tag Dish One'),
  null, (select ids from gt), '{}', null) $$, 'P0001', 'too_many_tags', 'update_pick: 11 global tag ids raise');
select lives_ok($$ select public.update_pick(
  (select k.id from public.picks k join public.dishes d on d.id = k.dish_id
   where k.user_id = (select b from u) and d.name = 'Tag Dish One'),
  null, (select ids[2:11] from gt), '{}', null) $$, 'update_pick: 10 global tag ids work');
select throws_ok($$ select public.update_pick(
  (select k.id from public.picks k join public.dishes d on d.id = k.dish_id
   where k.user_id = (select b from u) and d.name = 'Tag Dish One'),
  null, '{}', array['t1','t2','t3','t4','t5','t6','t7','t8','t9','t10','t11'], null) $$,
  'P0001', 'too_many_tags', 'update_pick: 11 personal names raise');
select lives_ok($$ select public.update_pick(
  (select k.id from public.picks k join public.dishes d on d.id = k.dish_id
   where k.user_id = (select b from u) and d.name = 'Tag Dish One'),
  null, '{}', array['t1','t2','t3','t4','t5','t6','t7','t8','t9','t10'], null) $$,
  'update_pick: 10 personal names work');
reset role;

-- ===== Storage caps =====
set local role authenticated;
select public.test_login((select c from u));
select lives_ok(format($$ insert into storage.objects (bucket_id, name, owner_id) values
  ('avatars', '%1$s/avatar-1.jpg', '%1$s'), ('avatars', '%1$s/avatar-2.jpg', '%1$s'),
  ('avatars', '%1$s/avatar-3.jpg', '%1$s') $$, (select c from u)), 'three avatar objects are fine');
select throws_ok(format($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('avatars', '%1$s/avatar-4.jpg', '%1$s') $$, (select c from u)),
  '42501', null, 'the 4th avatar object is refused');
select public.test_login((select d from u));
select lives_ok(format($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('avatars', '%1$s/avatar-1.jpg', '%1$s') $$, (select d from u)),
  'other people''s folders do not count');
reset role;

insert into storage.objects (bucket_id, name, owner_id)
select 'pick-photos', (select c from u) || '/pick-' || i || '.jpg', (select c from u)::text
from generate_series(1, 1000) i;
insert into storage.objects (bucket_id, name, owner_id)
select 'pick-photos', (select e from u) || '/pick-' || i || '.jpg', (select e from u)::text
from generate_series(1, 1000) i;
set local role authenticated;
select public.test_login((select c from u));
select throws_ok(format($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('pick-photos', '%1$s/pick-5000.jpg', '%1$s') $$, (select c from u)),
  '42501', null, 'with 1,000 pick photos in the folder the next upload is refused');
select public.test_login((select d from u));
select lives_ok(format($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('pick-photos', '%1$s/pick-1.jpg', '%1$s') $$, (select d from u)),
  'other people''s pick-photos folders do not count');
reset role;

-- A person without a profile (a deleted account's still-valid token) cannot upload.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000f1');
set local role authenticated;
select public.test_login('00000000-0000-0000-0000-0000000000f1');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values
  ('avatars', '00000000-0000-0000-0000-0000000000f1/avatar-1.jpg', '00000000-0000-0000-0000-0000000000f1') $$,
  '42501', null, 'no profile: no avatar upload');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values
  ('pick-photos', '00000000-0000-0000-0000-0000000000f1/pick-1.jpg', '00000000-0000-0000-0000-0000000000f1') $$,
  '42501', null, 'no profile: no pick photo upload');
reset role;

-- ===== Request throttle (follow_push_log shared with followed) =====
insert into public.push_tokens (user_id, expo_token)
values ('00000000-0000-4000-8000-000000000007', 'ExponentPushToken[priya]'),
       ('00000000-0000-4000-8000-000000000001', 'ExponentPushToken[josie]'),
       ('00000000-0000-4000-8000-000000000002', 'ExponentPushToken[mike]');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000006');
select public.unfollow_user('00000000-0000-4000-8000-000000000007');
select public.follow_user('00000000-0000-4000-8000-000000000007');
reset role;
set constraints all immediate; set constraints all deferred;
select is(public.t_pushes('00000000-0000-4000-8000-000000000007', 'follow_requested'), 1,
  'Sam''s first request pushes Priya');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000006');
select public.unfollow_user('00000000-0000-4000-8000-000000000007');
select public.follow_user('00000000-0000-4000-8000-000000000007');
reset role;
set constraints all immediate; set constraints all deferred;
select is((select count(*)::int from public.notifications n join public.activities a on a.id = n.activity_id
  where n.user_id = '00000000-0000-4000-8000-000000000007' and a.type = 'follow_requested'
    and a.actor_id = '00000000-0000-4000-8000-000000000006'), 1,
  'a second request notifies Priya again');
select is((select count(*)::int from public.push_outbox o join public.activities a on a.id = o.activity_id
  where o.user_id = '00000000-0000-4000-8000-000000000007' and a.type = 'follow_requested'
    and a.actor_id = '00000000-0000-4000-8000-000000000006'), 0,
  'but within 24 hours it queues no second push');
select is((select count(*)::int from public.follow_push_log
  where actor_id = '00000000-0000-4000-8000-000000000006'
    and user_id = '00000000-0000-4000-8000-000000000007'), 1, 'the pair is in follow_push_log');

-- ===== Save-all throttle =====
delete from public.activities where type = 'saved_from_list';
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select cmp_ok(public.save_list('josies-vancouver'), '>', 0, 'Mike saves Josie''s list');
reset role;
set constraints all immediate; set constraints all deferred;
select is(public.t_pushes('00000000-0000-4000-8000-000000000001', 'saved_from_list'), 1, 'one push for Josie');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select public.unsave_dish(dish_id) from public.saves where user_id = '00000000-0000-4000-8000-000000000002';
select cmp_ok(public.save_list('josies-vancouver'), '>', 0, 'Mike unsaves everything and saves the list again');
reset role;
set constraints all immediate; set constraints all deferred;
select is((select count(*)::int from public.activities where type = 'saved_from_list'
  and actor_id = '00000000-0000-4000-8000-000000000002'), 2, 'two saved_from_list activities');
select is(public.t_notes('00000000-0000-4000-8000-000000000001', 'saved_from_list'), 2,
  'Josie has two notifications');
select is(public.t_pushes('00000000-0000-4000-8000-000000000001', 'saved_from_list'), 1,
  'but only one push');

-- ===== Quiet flagged accounts =====
select public._set_trust((select e from u), 'flagged', 'moderator');
update public.profiles set visibility = 'private' where id = (select e from u);
set local role authenticated;
select public.test_login((select e from u));
select public.follow_user('00000000-0000-4000-8000-000000000001');
reset role;
set constraints all immediate; set constraints all deferred;
select is((select count(*)::int from public.follows where follower_id = (select e from u)
  and followee_id = '00000000-0000-4000-8000-000000000001' and status = 'active'), 1,
  'a flagged person can follow Josie (public)');
select is((select count(*)::int from public.notifications n join public.activities a on a.id = n.activity_id
  where n.user_id = '00000000-0000-4000-8000-000000000001' and a.actor_id = (select e from u)), 0,
  'but Josie gets no notification from them');
select is((select count(*)::int from public.push_outbox o join public.activities a on a.id = o.activity_id
  where o.user_id = '00000000-0000-4000-8000-000000000001' and a.actor_id = (select e from u)), 0,
  'and no push');

set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select public.follow_user((select e from u));
reset role;
set constraints all immediate; set constraints all deferred;
set local role authenticated;
select public.test_login((select e from u));
select public.respond_follow_request('00000000-0000-4000-8000-000000000002', true);
reset role;
set constraints all immediate; set constraints all deferred;
select is(public.t_notes('00000000-0000-4000-8000-000000000002', 'follow_accepted'), 1,
  'a flagged person approving a request still notifies the requester');
select is(public.t_pushes('00000000-0000-4000-8000-000000000002', 'follow_accepted'), 1, 'and pushes');

-- A flagged person asking to follow a private account is quiet too.
select public._set_trust((select d from u), 'flagged', 'moderator');
set local role authenticated;
select public.test_login((select d from u));
select public.follow_user('00000000-0000-4000-8000-000000000007');
reset role;
set constraints all immediate; set constraints all deferred;
select is((select count(*)::int from public.follows where follower_id = (select d from u)
  and followee_id = '00000000-0000-4000-8000-000000000007' and status = 'requested'), 1,
  'a flagged person can ask to follow Priya');
select is((select count(*)::int from public.activities
  where actor_id = (select d from u) and type = 'follow_requested'), 1,
  'the request is on the activity log');
select is((select count(*)::int from public.notifications n join public.activities a on a.id = n.activity_id
  where a.actor_id = (select d from u) and a.type = 'follow_requested') + (select count(*)::int from public.push_outbox o
  join public.activities a on a.id = o.activity_id where a.actor_id = (select d from u) and a.type = 'follow_requested'), 0,
  'but Priya gets no notification and no push');

-- A push queued before the actor was flagged is skipped.
set local role authenticated;
select public.test_login((select b from u));
select public.follow_user('00000000-0000-4000-8000-000000000001');
reset role;
set constraints all immediate; set constraints all deferred;
select is((select count(*)::int from public.push_outbox o join public.activities a on a.id = o.activity_id
  where o.user_id = '00000000-0000-4000-8000-000000000001' and a.actor_id = (select b from u)), 1,
  'B''s follow queued a push for Josie');
select public._set_trust((select b from u), 'flagged', 'reports');
select is((select count(*)::int from public.claim_push_batch(100) c join public.activities a on a.id = c.activity_id
  where a.actor_id = (select b from u)), 0, 'claim_push_batch does not claim it');
select is((select o.status from public.push_outbox o join public.activities a on a.id = o.activity_id
  where a.type = 'followed' and a.actor_id = (select b from u)), 'skipped', 'the pre-flag push is skipped');

select * from finish();
rollback;
