begin;
create extension if not exists pgtap with schema extensions;

select plan(58);

-- Reports and moderation (Phase 7, Task 4). Runs on the dev seed: Josie ...0001, Mike ...0002,
-- Ari ...0003, Alli ...0004, Dev ...0005 (all trusted), Sam ...0006 (new), Priya ...0007
-- (private). Rolls back.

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
  insert into public.profiles (id, username, display_name) values (v_id, p_name, p_name);
  return v_id;
end;
$$;

create function public.t_level(p_user uuid) returns text language sql as $$
  select trust_level::text from public.profiles where id = p_user;
$$;

create temp table ids as select
  '00000000-0000-4000-8000-000000000001'::uuid as josie,
  '00000000-0000-4000-8000-000000000002'::uuid as mike,
  '00000000-0000-4000-8000-000000000003'::uuid as ari,
  '00000000-0000-4000-8000-000000000004'::uuid as alli,
  '00000000-0000-4000-8000-000000000005'::uuid as dev,
  '00000000-0000-4000-8000-000000000006'::uuid as sam,
  '00000000-0000-4000-8000-000000000007'::uuid as priya,
  (select k.id from public.picks k join public.dishes d on d.id = k.dish_id
    where k.user_id = '00000000-0000-4000-8000-000000000001' and d.name = 'Pork Gyro' limit 1) as gyro,
  (select k.id from public.picks k join public.dishes d on d.id = k.dish_id
    where k.user_id = '00000000-0000-4000-8000-000000000006' and d.name = 'Omakase' limit 1) as omakase,
  (select k.id from public.picks k where k.user_id = '00000000-0000-4000-8000-000000000007' limit 1) as priya_pick,
  (select id from public.shared_lists where slug = 'josies-sushi') as sushi_list,
  (select id from public.shared_lists where slug = 'josies-old-list') as old_list,
  (select id from public.places order by id limit 1) as a_place;
grant select on ids to authenticated, service_role;
create temp table saved (k text primary key, v uuid);
grant select, insert on saved to authenticated;

-- ===== Mike reports Josie's pick =====
set local role authenticated;
select public.test_login((select mike from ids));

insert into saved select 'r1', public.report_content('pick', (select gyro from ids), 'spam');
select ok((select v from saved where k = 'r1') is not null, 'Mike can report Josie''s pick and gets an id');
select is(public.report_content('pick', (select gyro from ids), 'offensive'), (select v from saved where k = 'r1'),
  'the same report again returns the same id');
reset role;
select is((select count(*)::int from public.reports where reporter_id = (select mike from ids) and target_id = (select gyro from ids)),
  1, 'and adds no row');
set local role authenticated;
select public.test_login((select mike from ids));
select throws_ok($$select public.report_content('pick', (select gyro from ids), 'spam', repeat('x', 501))$$,
  'P0001', 'invalid_report', 'details over 500 characters are refused');
select lives_ok($$select public.report_content('place', (select a_place from ids), 'other', '   ')$$,
  'blank details are accepted');
reset role;
select is((select details from public.reports where reporter_id = (select mike from ids) and target_type = 'place'),
  null, 'and stored as null');

-- ===== things the reporter cannot see, or own =====
set local role authenticated;
select public.test_login((select mike from ids));
select throws_ok($$select public.report_content('pick', (select priya_pick from ids), 'spam')$$,
  'P0001', 'report_target_unavailable', 'a pick of a private person Mike does not follow is unavailable');
select throws_ok($$select public.report_content('pick', gen_random_uuid(), 'spam')$$,
  'P0001', 'report_target_unavailable', 'an unknown pick is unavailable');
select throws_ok($$select public.report_content('place', gen_random_uuid(), 'spam')$$,
  'P0001', 'report_target_unavailable', 'an unknown place is unavailable');
select throws_ok($$select public.report_content('list', (select old_list from ids), 'spam')$$,
  'P0001', 'report_target_unavailable', 'a turned-off list is unavailable');
select lives_ok($$select public.report_content('profile', (select priya from ids), 'spam')$$,
  'a private profile can still be reported (only a block hides a profile)');
select public.test_login((select josie from ids));
select throws_ok($$select public.report_content('pick', (select gyro from ids), 'spam')$$,
  'P0001', 'invalid_report', 'Josie cannot report her own pick');
select throws_ok($$select public.report_content('profile', (select josie from ids), 'spam')$$,
  'P0001', 'invalid_report', 'or her own profile');
select throws_ok($$select public.report_content('list', (select sushi_list from ids), 'spam')$$,
  'P0001', 'invalid_report', 'or her own list');
select public.test_login(null);
select throws_ok($$select public.report_content('place', (select a_place from ids), 'spam')$$,
  '42501', null, 'signed out cannot report');
reset role;

-- ===== a block either way hides the profile =====
insert into public.blocks (blocker_id, blocked_id) values ((select josie from ids), (select mike from ids));
set local role authenticated;
select public.test_login((select mike from ids));
select throws_ok($$select public.report_content('profile', (select josie from ids), 'spam')$$,
  'P0001', 'report_target_unavailable', 'Mike cannot report Josie across her block');
select throws_ok($$select public.report_content('list', (select sushi_list from ids), 'spam')$$,
  'P0001', 'report_target_unavailable', 'or her list');
reset role;
delete from public.blocks;

-- ===== the daily limit =====
create temp table fresh as select public.t_user('rep_fresh') as id;
grant select on fresh to authenticated;
set local role authenticated;
select public.test_login((select id from fresh));
select lives_ok($$select public.report_content('place', p.id, 'spam') from (select id from public.places order by id limit 20) p$$,
  'a fresh user can send 20 reports');
select throws_ok($$select public.report_content('place', p.id, 'spam') from (select id from public.places order by id offset 20 limit 1) p$$,
  'P0001', 'report_limit', 'the 21st raises report_limit');
reset role;

-- ===== auto-flag =====
set local role authenticated;
select public.test_login((select mike from ids));
select public.report_content('pick', (select omakase from ids), 'spam');
select public.test_login((select ari from ids));
select public.report_content('pick', (select omakase from ids), 'spam');
reset role;
select is(public.t_level((select sam from ids)), 'new', 'two trusted reporters leave Sam alone');
set local role authenticated;
select public.test_login((select dev from ids));
select public.report_content('profile', (select sam from ids), 'harassment');
reset role;
select is(public.t_level((select sam from ids)), 'flagged', 'a third trusted reporter flags Sam');
select is((select count(*)::int from public.trust_events where user_id = (select sam from ids) and to_level = 'flagged' and reason = 'reports'),
  1, 'with a reports event');

-- three fresh reporters do not count
create temp table crowd as select public.t_user('crowd_a') as a, public.t_user('crowd_b') as b, public.t_user('crowd_c') as c;
grant select on crowd to authenticated;
set local role authenticated;
select public.test_login((select a from crowd));
select public.report_content('profile', (select dev from ids), 'spam');
select public.test_login((select b from crowd));
select public.report_content('profile', (select dev from ids), 'spam');
select public.test_login((select c from crowd));
select public.report_content('profile', (select dev from ids), 'spam');
reset role;
select is(public.t_level((select dev from ids)), 'trusted', 'three new reporters never flag Dev');

-- a dismissed report stops counting
set local role authenticated;
select public.test_login((select mike from ids));
select public.report_content('profile', (select alli from ids), 'spam');
select public.test_login((select ari from ids));
select public.report_content('profile', (select alli from ids), 'spam');
reset role;
set local role service_role;
select public.mod_resolve_report((select id from public.reports where reporter_id = (select mike from ids) and target_id = (select alli from ids)), 'dismissed');
reset role;
set local role authenticated;
select public.test_login((select dev from ids));
select public.report_content('profile', (select alli from ids), 'spam');
reset role;
select is(public.t_level((select alli from ids)), 'trusted', 'a dismissed report does not count towards the three');
select ok((select resolved_at from public.reports where reporter_id = (select mike from ids) and target_id = (select alli from ids)) is not null,
  'and resolving sets resolved_at');

-- ===== moderation functions =====
set local role service_role;
select is((select count(*)::int from public.mod_list_reports() where target_label = 'Omakase · Sushi Dai'), 2,
  'mod_list_reports labels a pick as dish · place');
select is((select count(*)::int from public.mod_list_reports() where target_label = '@samokafor'), 1,
  'and a profile as @username');
select is((select reporter_username from public.mod_list_reports() where target_label = '@samokafor'), 'devpatel',
  'with the reporter''s username');
select is((select owner_username from public.mod_list_reports() where target_label = '@samokafor'), 'samokafor',
  'and the owner''s');
select is((select count(*)::int from public.mod_list_reports('dismissed')), 1, 'the status filter works');

select lives_ok($$select public.mod_set_trust('samokafor', 'new', 'cleared on review')$$, 'mod_set_trust unflags Sam');
select is(public.t_level((select sam from ids)), 'new', 'Sam is new again');
select is((select reason || '/' || note from public.trust_events where user_id = (select sam from ids) and to_level = 'new' order by created_at desc limit 1),
  'moderator/cleared on review', 'with a moderator event and note');
select is((select trust_level::text from public.mod_whois('samokafor') limit 1), 'new', 'mod_whois shows the level');
select ok((select count(*) from public.mod_whois('samokafor')) >= 2, 'and the trust events');

select lives_ok($$select public.mod_turn_off_list('josies-sushi')$$, 'mod_turn_off_list runs');
select is((select is_active from public.shared_lists where slug = 'josies-sushi'), false, 'and turns the list off');
reset role;

-- ===== a moderator's decision resets the count (fix round 1) =====
-- Sam was unflagged above; his three trusted reports are still open. A fresh account's report
-- must not bring the flag back.
create temp table late as select public.t_user('late_reporter') as id;
grant select on late to authenticated;
set local role authenticated;
select public.test_login((select id from late));
select public.report_content('profile', (select sam from ids), 'spam');
reset role;
select is(public.t_level((select sam from ids)), 'new', 'after a moderator unflag, an old open report does not re-flag');

-- Three NEW trusted reports after the decision flag again.
update public.trust_events set created_at = now() - interval '1 day'
  where user_id = (select sam from ids) and reason = 'moderator';
update public.reports set status = 'dismissed', created_at = now() - interval '2 days'
  where target_id in ((select sam from ids), (select omakase from ids));
set local role authenticated;
select public.test_login((select mike from ids));
select public.report_content('pick', (select omakase from ids), 'spam');
select public.test_login((select ari from ids));
select public.report_content('pick', (select omakase from ids), 'spam');
reset role;
select is(public.t_level((select sam from ids)), 'new', 'two new trusted reports are not enough');
set local role authenticated;
select public.test_login((select dev from ids));
select public.report_content('profile', (select sam from ids), 'spam');
reset role;
select is(public.t_level((select sam from ids)), 'flagged', 'three new trusted reports flag again');

-- One reporter filing several reports counts once.
create temp table van as select id from public.shared_lists where slug = 'josies-vancouver';
grant select on van to authenticated;
set local role authenticated;
select public.test_login((select mike from ids));
select public.report_content('profile', (select josie from ids), 'spam');
select public.report_content('list', (select id from van), 'spam');
select public.test_login((select ari from ids));
select public.report_content('profile', (select josie from ids), 'spam');
reset role;
select is(public.t_level((select josie from ids)), 'trusted', 'one reporter with several reports counts once');

-- Reports older than 30 days do not count.
update public.reports set created_at = now() - interval '31 days'
  where reporter_id = (select ari from ids) and target_id = (select josie from ids);
set local role authenticated;
select public.test_login((select dev from ids));
select public.report_content('profile', (select josie from ids), 'spam');
reset role;
select is(public.t_level((select josie from ids)), 'trusted', 'a 31-day-old report no longer counts');

-- Usernames and slugs are case-insensitive in the moderation functions.
set local role service_role;
select is((select trust_level::text from public.mod_whois('SamOkafor') limit 1), 'flagged', 'mod_whois ignores case');
-- mod_unflag only ever lifts a flag: it never demotes a trusted account (trust is sticky).
create temp table ev0 as select count(*)::int as n from public.trust_events where user_id = (select alli from ids);
select throws_ok($$select public.mod_unflag('allimercer')$$, 'P0001', 'not_flagged', 'mod_unflag refuses an account that is not flagged');
select is(public.t_level((select alli from ids)), 'trusted', 'and a trusted account stays trusted');
select is((select count(*)::int from public.trust_events where user_id = (select alli from ids)), (select n from ev0),
  'with no trust event added');
select throws_ok($$select public.mod_unflag('nobody_here')$$, 'P0001', 'profile_not_found', 'mod_unflag on an unknown user');
select is(public.mod_unflag('SamOkafor', 'cleared'), 'new'::public.trust_level, 'mod_unflag lifts a flag (case-insensitive) and returns the new level');
select is((select note from public.trust_events where user_id = (select sam from ids) and reason = 'moderator' and to_level = 'new' order by created_at desc limit 1),
  'cleared', 'with a moderator event and note');
select lives_ok($$select public.mod_set_trust('SAMOKAFOR', 'new')$$, 'mod_set_trust ignores case');
select lives_ok($$select public.mod_turn_off_list('JOSIES-RAMEN')$$, 'mod_turn_off_list ignores case');
reset role;
select is((select is_active from public.shared_lists where slug = 'josies-ramen'), false, 'and the list is off');

-- ===== privileges =====
set local role authenticated;
select throws_ok($$select count(*) from public.reports$$, '42501', null, 'authenticated cannot select reports');
select throws_ok($$insert into public.reports (reporter_id, target_type, target_id, reason) values (null, 'place', gen_random_uuid(), 'spam')$$,
  '42501', null, 'or insert into them');
reset role;
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and (p.proname like 'mod\_%' or p.proname in ('_check_report_threshold', '_report_target_owner'))
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  0, 'no mod_* or internal report function is executable by anon or authenticated');

select is((select count(*)::int from information_schema.role_table_grants
  where table_schema = 'public' and table_name = 'device_attestations'
    and grantee in ('anon', 'authenticated') and privilege_type in ('INSERT', 'UPDATE', 'DELETE')),
  0, 'client roles cannot write device_attestations');
select is((select count(*)::int from information_schema.role_table_grants
  where table_schema = 'public' and table_name = 'activities'
    and grantee in ('anon', 'authenticated') and privilege_type in ('INSERT', 'UPDATE', 'DELETE')),
  0, 'client roles cannot write activities');

-- ===== deleting the reporter keeps the report =====
create temp table gone as select public.t_user('rep_gone') as id;
grant select on gone to authenticated;
set local role authenticated;
select public.test_login((select id from gone));
select public.report_content('place', (select a_place from ids), 'other');
reset role;
delete from auth.users where id = (select id from gone);
select is((select count(*)::int from public.reports where reporter_id is null and target_type = 'place' and reason = 'other'), 1,
  'a deleted reporter''s report stays, anonymised');

select * from finish();
rollback;
