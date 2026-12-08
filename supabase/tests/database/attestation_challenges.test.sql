begin;
create extension if not exists pgtap with schema extensions;

select plan(25);

-- Real device checks (Phase 8, Task 4): attestation challenges, key_id and cleanup.
-- Runs on the dev seed: Josie ...0001, Mike ...0002. Rolls back.

create function public.test_login(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

-- ===== Structure and privileges =====
select has_table('public', 'attestation_challenges', 'attestation_challenges exists');
select ok(not has_table_privilege('authenticated', 'public.attestation_challenges', 'select'), 'clients cannot read challenges');
select ok(not has_table_privilege('authenticated', 'public.attestation_challenges', 'insert'), 'clients cannot write challenges');
select ok(not has_table_privilege('anon', 'public.attestation_challenges', 'select'), 'anon cannot read challenges');
select has_column('public', 'device_attestations', 'key_id', 'device_attestations.key_id exists');
select ok(not has_function_privilege('anon', 'public.issue_attestation_challenge()', 'execute'), 'anon cannot issue a challenge');
select ok(has_function_privilege('authenticated', 'public.issue_attestation_challenge()', 'execute'), 'authenticated can issue a challenge');
select ok(not has_function_privilege('authenticated', 'public.consume_attestation_challenge(uuid, text)', 'execute'), 'clients cannot consume a challenge');
select ok(has_function_privilege('service_role', 'public.consume_attestation_challenge(uuid, text)', 'execute'), 'service_role can consume a challenge');
select ok(has_function_privilege('service_role', 'public.record_attestation(uuid, text, text, text)', 'execute'), 'service_role can run the 4-argument record_attestation');

-- ===== Issuing =====
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000001');
create temp table c1 as select public.issue_attestation_challenge() as c;
create temp table c2 as select public.issue_attestation_challenge() as c;
grant select on c1, c2 to service_role;
reset role;

select ok((select c ~ '^[A-Za-z0-9_-]{43}$' from c1), 'a challenge is 43 base64url characters');
select isnt((select c from c1), (select c from c2), 'two challenges differ');

-- A person without a profile.
set local role authenticated;
select public.test_login(gen_random_uuid());
select throws_ok($$ select public.issue_attestation_challenge() $$, 'P0001', 'profile_not_found', 'no profile: profile_not_found');
select public.test_login('00000000-0000-4000-8000-000000000001');
reset role;

-- ===== Consuming =====
set local role service_role;
select is(public.consume_attestation_challenge('00000000-0000-4000-8000-000000000002', (select c from c1)), false, 'another person''s challenge is refused');
select is(public.consume_attestation_challenge('00000000-0000-4000-8000-000000000001', (select c from c1)), true, 'the owner consumes it once');
select is(public.consume_attestation_challenge('00000000-0000-4000-8000-000000000001', (select c from c1)), false, 'a second use is refused');
select is(public.consume_attestation_challenge('00000000-0000-4000-8000-000000000001', 'not-a-challenge'), false, 'an unknown challenge is refused');
reset role;

insert into public.attestation_challenges (user_id, challenge, created_at)
values ('00000000-0000-4000-8000-000000000001', 'old-six-minutes', now() - interval '6 minutes');
select is(public.consume_attestation_challenge('00000000-0000-4000-8000-000000000001', 'old-six-minutes'), false, 'a 6-minute-old challenge is refused');

-- ===== The limit: 20 in 24 hours (2 issued, plus one inserted by hand) =====
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000001');
select public.issue_attestation_challenge() from generate_series(1, 16);
select ok(public.issue_attestation_challenge() is not null, 'the 20th challenge in 24 hours works');
select throws_ok($$ select public.issue_attestation_challenge() $$, 'P0001', 'attest_limit', 'the 21st raises attest_limit');
reset role;

-- ===== key_id (Sam has no device check in the seed) =====
select is(public.record_attestation('00000000-0000-4000-8000-000000000006', 'ios', 'passed', 'key-abc'), 'passed', 'record_attestation takes a key id');
select is((select key_id from public.device_attestations where user_id = '00000000-0000-4000-8000-000000000006' and platform = 'ios'), 'key-abc', 'the key id is stored');
select is(public.record_attestation('00000000-0000-4000-8000-000000000002', 'android', 'failed'), 'failed', 'the 3-argument call still works');

-- ===== run_cleanup =====
delete from public.attestation_challenges;
insert into public.attestation_challenges (user_id, challenge, created_at) values
  ('00000000-0000-4000-8000-000000000001', 'old-25-hours', now() - interval '25 hours'),
  ('00000000-0000-4000-8000-000000000001', 'fresh-one', now());
create temp table cleaned on commit drop as select public.run_cleanup() as r;
select is((select r ->> 'attestation_challenges' from cleaned), '1', 'run_cleanup reports one deleted challenge');
select is((select array_agg(challenge order by challenge) from public.attestation_challenges), array['fresh-one'], 'run_cleanup deleted the 25-hour-old challenge and kept the fresh one');

select * from finish();
rollback;
