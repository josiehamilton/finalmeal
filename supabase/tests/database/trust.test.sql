begin;
create extension if not exists pgtap with schema extensions;

select plan(54);

-- Trust levels (Phase 7, Task 3). Runs on the dev seed: Josie ...0001, Mike ...0002, Sam ...0006
-- (new, 10 days old, one pick). Fresh people are made here with a chosen age. Rolls back.

create function public.test_login(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

-- A new person, created_at set by the superuser.
create function public.t_user(p_name text, p_days numeric) returns uuid
language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    p_name || '@example.com', now(), '{}', '{}', now(), now(), '', '', '', '');
  insert into public.profiles (id, username, display_name, created_at)
  values (v_id, p_name, p_name, now() - p_days * interval '1 day');
  return v_id;
end;
$$;

-- A pick of an existing dish (by name) or of a fresh dish at a place (by place name).
create function public.t_pick(p_user uuid, p_dish text, p_tier public.pick_tier default 'honorable')
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.picks (user_id, dish_id, tier, slot, original_dish_name)
  select p_user, d.id, p_tier, case when p_tier = 'final' then 1 end, d.name
  from public.dishes d where d.name = p_dish
  order by d.created_at limit 1
  returning id into v_id;
  return v_id;
end;
$$;

create function public.t_level(p_user uuid) returns text language sql as $$
  select trust_level::text from public.profiles where id = p_user;
$$;

-- One more dish at Skewers (Pork Gyro's place), so a second pick can sit at the same place.
insert into public.dishes (place_id, name)
select place_id, 'Trust Test Skewer' from public.dishes where name = 'Pork Gyro' limit 1;

create temp table u as select
  public.t_user('trust_a', 10) as a, public.t_user('trust_b', 10) as b,
  public.t_user('trust_c', 10) as c, public.t_user('trust_d', 2) as d,
  public.t_user('trust_e', 10) as e, public.t_user('trust_f', 10) as f,
  public.t_user('trust_g', 10) as g;
grant select on u to authenticated, service_role;

-- ===== Structure =====
select has_table('public', 'trust_events', 'trust_events exists');
select ok(not has_table_privilege('authenticated', 'public.trust_events', 'select'), 'clients cannot read trust_events');
select ok(not has_table_privilege('anon', 'public.trust_events', 'select'), 'anon cannot read trust_events');
select has_function('public', '_evaluate_trust', array['uuid'], '_evaluate_trust exists');
select has_function('public', '_set_trust', array['uuid', 'trust_level', 'text', 'text'], '_set_trust exists');
select ok(not has_function_privilege('authenticated', 'public._set_trust(uuid, public.trust_level, text, text)', 'execute'), 'clients cannot run _set_trust');
select ok(not has_function_privilege('authenticated', 'public._evaluate_trust(uuid)', 'execute'), 'clients cannot run _evaluate_trust');
select ok(not has_function_privilege('authenticated', 'public.refresh_trust_levels()', 'execute'), 'clients cannot run refresh_trust_levels');
select ok(has_function_privilege('service_role', 'public.refresh_trust_levels()', 'execute'), 'service_role can run refresh_trust_levels');
select ok(not has_function_privilege('authenticated', 'public.record_attestation(uuid, text, text, text)', 'execute'), 'clients cannot run record_attestation');
select ok(not has_function_privilege('anon', 'public.record_attestation(uuid, text, text, text)', 'execute'), 'anon cannot run record_attestation');
select ok(has_function_privilege('service_role', 'public.record_attestation(uuid, text, text, text)', 'execute'), 'service_role can run record_attestation');
select is((select count(*)::int from cron.job where jobname = 'refresh-trust-levels'), 1, 'one cron job named refresh-trust-levels');

-- ===== The rule, step by step (A: 10 days old) =====
select public.t_pick((select a from u), 'Pork Gyro', 'final');
select is(public.t_level((select a from u)), 'new', 'one pick: new');
select public.t_pick((select a from u), 'Trust Test Skewer');
select is(public.t_level((select a from u)), 'new', 'a second pick at the same place: new');
select public.t_pick((select a from u), 'Tonkotsu Ramen');
select is(public.t_level((select a from u)), 'new', 'a second place, but no bio, photo or attestation: new');
update public.profiles set bio = '   ' where id = (select a from u);
select is(public.t_level((select a from u)), 'new', 'a bio of only spaces: new');
update public.profiles set bio = 'Hungry.' where id = (select a from u);
select is(public.t_level((select a from u)), 'new', 'a real bio but no attestation: new');
select public.record_attestation((select a from u), 'ios', 'failed');
select is(public.t_level((select a from u)), 'new', 'a failed attestation: new');

-- ===== Counts move with trust =====
select is((select final_count from public.dish_stats where dish_id = (select id from public.dishes where name = 'Pork Gyro')), 2,
  'before promotion Pork Gyro has two finals (A not counted)');
select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select final_count from public.get_pick_detail((select id from public.picks where user_id = '00000000-0000-4000-8000-000000000001' and original_dish_name = 'Pork Gyro'))), 2,
  'get_pick_detail agrees: 2');
reset role;

select is(public.record_attestation((select a from u), 'ios', 'passed'), 'passed', 'a passed attestation answers passed');
select is(public.t_level((select a from u)), 'trusted', 'the rule is met: trusted');
select is((select count(*)::int from public.trust_events where user_id = (select a from u) and reason = 'rule' and from_level = 'new' and to_level = 'trusted'), 1,
  'one rule event');
select is((select final_count from public.dish_stats where dish_id = (select id from public.dishes where name = 'Pork Gyro')), 3,
  'after promotion Pork Gyro has three finals');
select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select final_count from public.get_pick_detail((select id from public.picks where user_id = '00000000-0000-4000-8000-000000000001' and original_dish_name = 'Pork Gyro'))), 3,
  'get_pick_detail agrees: 3');
reset role;

-- ===== Flagged accounts are never promoted =====
update public.profiles set trust_level = 'flagged' where id = (select a from u);
select is((select final_count from public.dish_stats where dish_id = (select id from public.dishes where name = 'Pork Gyro')), 2,
  'flagged: back to 2');
select public.t_pick((select a from u), 'Chicken Karaage');
update public.profiles set bio = 'Still hungry.' where id = (select a from u);
select is(public.refresh_trust_levels(), 0, 'the sweep promotes nobody (A is flagged, B is short of an attestation)');
select is(public.t_level((select a from u)), 'flagged', 'a flagged account stays flagged after triggers and the sweep');
select public._set_trust((select a from u), 'new', 'moderator');
select is(public.t_level((select a from u)), 'trusted', '_set_trust to new re-evaluates and promotes at once');
select ok((select count(*) from public.trust_events where user_id = (select a from u) and reason = 'moderator') >= 1, 'the moderator change is logged');

-- ===== Sticky =====
delete from public.picks where user_id = (select a from u) and original_dish_name <> 'Pork Gyro';
select is(public.t_level((select a from u)), 'trusted', 'a trusted account stays trusted with one pick left');

-- ===== Avatar instead of a bio =====
select public.t_pick((select c from u), 'Pork Gyro');
select public.t_pick((select c from u), 'Tonkotsu Ramen');
select public.record_attestation((select c from u), 'ios', 'passed');
select is(public.t_level((select c from u)), 'new', 'no bio or photo: new');
update public.profiles set avatar_path = (select c from u)::text || '/avatar-1.jpg' where id = (select c from u);
select is(public.t_level((select c from u)), 'trusted', 'a photo meets the rule');

-- ===== Three days, and the sweep (D: 2 days old, all else met) =====
update public.profiles set bio = 'Hello' where id = (select d from u);
select public.t_pick((select d from u), 'Pork Gyro');
select public.t_pick((select d from u), 'Tonkotsu Ramen');
select public.record_attestation((select d from u), 'ios', 'passed');
select is(public.t_level((select d from u)), 'new', '2 days old: new');
update public.profiles set created_at = now() - interval '4 days' where id = (select d from u);
select is(public.refresh_trust_levels(), 1, 'the sweep promotes one person');
select is(public.t_level((select d from u)), 'trusted', 'and it is D');
select is(public.refresh_trust_levels(), 0, 'a second run promotes nobody');

-- ===== New accounts stay visible while new (B: everything but the attestation) =====
select public.t_pick((select b from u), 'Pork Gyro');
select public.t_pick((select b from u), 'Tonkotsu Ramen');
update public.profiles set bio = 'Bee' where id = (select b from u);
select is(public.t_level((select b from u)), 'new', 'B stays new');
insert into public.follows (follower_id, followee_id, status) values ('00000000-0000-4000-8000-000000000002', (select b from u), 'active');
insert into public.activities (actor_id, type, pick_id)
  select b.user_id, 'added_honorable', b.id from public.picks b where b.user_id = (select b from u) limit 1;
insert into public.shared_lists (owner_id, slug, title, filter)
  values ((select b from u), 'trust-b-list', 'B list', '{"scope":"everything"}'::jsonb);
select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.get_profile_picks((select b from u))), 2, 'B''s picks show on the profile as Mike');
select ok((select count(*) from public.following_feed()) > 0 and exists (select 1 from public.following_feed() f where f.actor_id = (select b from u)), 'B''s pick is in Mike''s following feed');
select is((select pick_count from public.get_shared_list('trust-b-list')), 2, 'B''s shared list shows both picks');
reset role;

-- ===== record_attestation =====
select throws_ok($$select public.record_attestation((select e from u), 'web', 'passed')$$, 'invalid_attestation', 'platform must be ios or android');
select throws_ok($$select public.record_attestation((select e from u), 'ios', 'maybe')$$, 'invalid_attestation', 'result must be a known one');
select lives_ok($$select public.record_attestation((select e from u), 'ios', 'failed') from generate_series(1, 10)$$, 'ten checks are recorded');
select throws_ok($$select public.record_attestation((select e from u), 'ios', 'failed')$$, 'attest_limit', 'the 11th check in a day raises attest_limit');
select public.record_attestation((select f from u), 'android', 'passed');
select public.record_attestation((select f from u), 'android', 'passed');
select is((select count(*)::int from public.device_attestations where user_id = (select f from u)), 1, 'two passed calls in a day leave one row');
select is(public.record_attestation((select f from u), 'android', 'passed'), 'passed', 'the repeat answers passed');

-- ===== Search hides flagged people except from followers =====
select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select ok(exists (select 1 from public.search_people('sam') s where s.id = '00000000-0000-4000-8000-000000000006'), 'Mike finds Sam');
reset role;
update public.profiles set trust_level = 'flagged' where id = '00000000-0000-4000-8000-000000000006';
insert into public.follows (follower_id, followee_id, status) values ((select g from u), '00000000-0000-4000-8000-000000000006', 'active');
select test_login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select ok(not exists (select 1 from public.search_people('sam') s where s.id = '00000000-0000-4000-8000-000000000006'), 'a flagged Sam is hidden from Mike');
reset role;
select test_login((select g from u));
set local role authenticated;
select ok(exists (select 1 from public.search_people('sam') s where s.id = '00000000-0000-4000-8000-000000000006'), 'a follower still finds the flagged Sam');
reset role;

-- ===== Seed =====
select is((select (created_at <= now() - interval '10 days' + interval '1 hour') from public.profiles where username = 'samokafor'), true, 'seed: Sam is about 10 days old');
select is((select trust_level::text from public.profiles where username = 'samokafor'), 'flagged', 'Sam is flagged by this test');
select is((select count(*)::int from public.profiles p where p.username in ('josiehamilton','mikebrennan','arimitchell','allimercer','devpatel','priyashah')
  and exists (select 1 from public.device_attestations d where d.user_id = p.id and d.result = 'passed' and d.platform = 'ios')), 6, 'seed: the six trusted people each have a passed attestation');

select * from finish();
rollback;
