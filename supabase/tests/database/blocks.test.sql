begin;
create extension if not exists pgtap with schema extensions;

select plan(34);

-- Blocks (Phase 7, Task 2): written only through block_user / unblock_user, which also end every
-- follow between the two. Runs on the dev seed: Josie ...0001, Mike ...0002, Ari ...0003,
-- Sam ...0006 (has asked to follow private Priya ...0007). Josie and Ari follow each other, and
-- so do Josie and Mike. Rolls back.

create function public.test_login(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

create temp table t_before as
  select (select count(*) from public.activities) as acts,
         (select count(*) from public.notifications) as notes,
         (select count(*) from public.push_outbox) as pushes;
grant select on t_before to authenticated;

-- ===== Structure =====
select has_function('public', 'block_user', array['uuid'], 'block_user exists');
select has_function('public', 'unblock_user', array['uuid'], 'unblock_user exists');
select has_function('public', 'get_blocked_accounts', 'get_blocked_accounts exists');
select ok(not has_function_privilege('anon', 'public.block_user(uuid)', 'execute'), 'anon cannot block');
select ok(not has_function_privilege('anon', 'public.unblock_user(uuid)', 'execute'), 'anon cannot unblock');
select ok(not has_function_privilege('anon', 'public.get_blocked_accounts()', 'execute'), 'anon cannot list blocks');

-- ===== Josie blocks Ari =====
select test_login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$select public.block_user('00000000-0000-4000-8000-000000000003')$$, 'Josie blocks Ari');
select is((select count(*)::int from public.blocks), 1, 'one blocks row');
select is((select count(*)::int from public.follows
  where '00000000-0000-4000-8000-000000000003' in (follower_id, followee_id)), 0,
  'every follow between Josie and Ari is gone, both directions');
select is((select count(*)::int from public.follows
  where '00000000-0000-4000-8000-000000000002' in (follower_id, followee_id)), 2,
  'Mike''s follows with Josie are untouched');
select lives_ok($$select public.block_user('00000000-0000-4000-8000-000000000003')$$, 'blocking again is fine');
select is((select count(*)::int from public.blocks), 1, 'still one blocks row');
select is((select count(*)::int from public.follows), 7, 'a repeat changes no follows (7 involve Josie)');

select throws_ok($$select public.block_user('00000000-0000-4000-8000-000000000001')$$,
  'P0001', 'cannot_block_self', 'cannot block yourself');
select throws_ok($$select public.block_user('99999999-0000-4000-8000-000000000009')$$,
  'P0001', 'profile_unavailable', 'an unknown person is unavailable');
select throws_ok($$insert into public.blocks (blocker_id, blocked_id)
  values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000004')$$,
  '42501', null, 'no direct insert into blocks');
select throws_ok($$delete from public.blocks$$, '42501', null, 'no direct delete from blocks');

-- ===== Sam blocks Priya: the pending request goes =====
select test_login('00000000-0000-4000-8000-000000000006');
select is((select count(*)::int from public.follows
  where follower_id = '00000000-0000-4000-8000-000000000006'
    and followee_id = '00000000-0000-4000-8000-000000000007'), 1, 'Sam has a pending request to Priya');
select lives_ok($$select public.block_user('00000000-0000-4000-8000-000000000007')$$, 'Sam blocks Priya');
select is((select count(*)::int from public.follows
  where follower_id = '00000000-0000-4000-8000-000000000006'
    and followee_id = '00000000-0000-4000-8000-000000000007'), 0, 'the pending request is deleted');

-- ===== What Ari sees =====
select test_login('00000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.blocks), 0, 'Ari cannot see Josie''s block');
select is((select count(*)::int from public.get_profile('00000000-0000-4000-8000-000000000001')), 0,
  'Ari gets no profile for Josie');
select throws_ok($$select public.follow_user('00000000-0000-4000-8000-000000000001')$$,
  'P0001', 'profile_unavailable', 'Ari cannot follow Josie');
select is((select count(*)::int from public.search_people('josie') where username = 'josiehamilton'), 0,
  'Josie is not in Ari''s search');
select throws_ok($$select * from public.get_shared_list('josies-vancouver')$$,
  'P0001', 'list_not_found', 'Josie''s list is not available to Ari');
select is((select count(*)::int from public.following_feed()
  where actor_id = '00000000-0000-4000-8000-000000000001'), 0, 'nothing by Josie in Ari''s feed');

-- ===== The list, unblock, block again =====
select test_login('00000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.get_blocked_accounts()
  where id = '00000000-0000-4000-8000-000000000003' and username = 'arimitchell'
    and blocked_at is not null), 1, 'Josie''s blocked list has Ari with a time');
select lives_ok($$select public.unblock_user('00000000-0000-4000-8000-000000000003')$$, 'Josie unblocks Ari');
select lives_ok($$select public.unblock_user('00000000-0000-4000-8000-000000000003')$$, 'unblocking twice is fine');
select is((select count(*)::int from public.get_blocked_accounts()), 0, 'the blocked list is empty');
select is((select count(*)::int from public.follows
  where '00000000-0000-4000-8000-000000000003' in (follower_id, followee_id)), 0,
  'unblocking does not restore the follows');
select test_login('00000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.get_profile('00000000-0000-4000-8000-000000000001')), 1,
  'Ari sees Josie''s profile again');
select test_login('00000000-0000-4000-8000-000000000001');
select lives_ok($$select public.block_user('00000000-0000-4000-8000-000000000003')$$, 'Josie blocks Ari again');

-- ===== Nothing is written for either person =====
reset role;
select is((select (count(*) = 0) from (
  select (select count(*) from public.activities) - acts as a,
         (select count(*) from public.notifications) - notes as n,
         (select count(*) from public.push_outbox) - pushes as p
  from t_before) d where a <> 0 or n <> 0 or p <> 0), true,
  'block, unblock and block again wrote no activities, notifications or pushes');

select * from finish();
rollback;
