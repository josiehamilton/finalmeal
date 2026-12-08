begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

-- Push tickets, receipts and retries (Phase 8, Task 2). Runs on the dev seed; rolls back.
-- Josie ...0001 follows nobody here: the activities are inserted by hand and the outbox rows too.

create temp table fx (act uuid, o1 uuid, o2 uuid, o3 uuid);
insert into fx select gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid();
insert into public.activities (id, actor_id, type, target_user_id)
select act, '00000000-0000-4000-8000-000000000002', 'followed', '00000000-0000-4000-8000-000000000001' from fx;
insert into public.push_outbox (id, user_id, activity_id, title, body, status, attempts)
select o1, '00000000-0000-4000-8000-000000000001'::uuid, act, 'Final Meal', 'a', 'sending', 1 from fx
union all select o2, '00000000-0000-4000-8000-000000000001', act, 'Final Meal', 'b', 'sending', 3 from fx
union all select o3, '00000000-0000-4000-8000-000000000001', act, 'Final Meal', 'c', 'sending', 1 from fx;

grant select on fx to service_role;
set local role service_role;

-- ===== retry =====
select public.finish_push_batch(array[(select o1 from fx)], 'retry', 'expo');
select is((select status || ':' || attempts from public.push_outbox where id = (select o1 from fx)),
  'pending:1', 'retry returns a row with attempts left to pending, attempts kept');
select public.finish_push_batch(array[(select o2 from fx)], 'retry', 'expo');
select is((select status from public.push_outbox where id = (select o2 from fx)),
  'failed', 'retry at attempt 3 fails for good');
select public.finish_push_batch(array[(select o3 from fx)], 'sent', 'expo');
select is((select status from public.push_outbox where id = (select o3 from fx)), 'sent', 'sent still works');
select public.finish_push_batch(array[(select o1 from fx)], 'retry', 'expo');
select is((select status from public.push_outbox where id = (select o1 from fx)), 'pending',
  'only sending rows are touched');
select throws_ok($$select public.finish_push_batch(array[]::uuid[], 'maybe', 'expo')$$, 'P0001', 'invalid_push_status',
  'an unknown status is refused');

-- ===== tickets =====
select public.record_push_tickets(jsonb_build_array(
  jsonb_build_object('outbox_id', (select o3 from fx), 'expo_token', 'tok-old', 'ticket_id', 'tk-old'),
  jsonb_build_object('outbox_id', (select o3 from fx), 'expo_token', 'tok-new', 'ticket_id', 'tk-new')));
select is((select count(*)::int from public.push_tickets where ticket_id in ('tk-old', 'tk-new')), 2, 'tickets are recorded');
select public.record_push_tickets(jsonb_build_array(
  jsonb_build_object('outbox_id', (select o3 from fx), 'expo_token', 'tok-old', 'ticket_id', 'tk-old')));
select is((select count(*)::int from public.push_tickets where ticket_id = 'tk-old'), 1, 'a ticket is recorded once');

update public.push_tickets set created_at = now() - interval '20 minutes' where ticket_id = 'tk-old';
select is((select array_agg(ticket_id) from public.claim_push_receipts(1000)), array['tk-old'],
  'claim_push_receipts skips tickets newer than 15 minutes');
select is((select count(*)::int from public.claim_push_receipts(1000)), 0, 'and claims each ticket once');
select isnt((select checked_at from public.push_tickets where ticket_id = 'tk-old'), null, 'the claim sets checked_at');
select is((select checked_at from public.push_tickets where ticket_id = 'tk-new'), null, 'the newer ticket is untouched');

-- ===== a ticket whose outbox row is gone =====
select lives_ok($$select public.record_push_tickets(jsonb_build_array(
  jsonb_build_object('outbox_id', gen_random_uuid(), 'expo_token', 'tok-x', 'ticket_id', 'tk-orphan'),
  jsonb_build_object('outbox_id', (select o3 from fx), 'expo_token', 'tok-y', 'ticket_id', 'tk-kept')))$$,
  'a ticket for a deleted outbox row does not raise');
select is((select array_agg(ticket_id order by ticket_id) from public.push_tickets where ticket_id in ('tk-orphan', 'tk-kept')),
  array['tk-kept'], 'it is skipped and the others are recorded');

-- ===== forgetting tokens =====
reset role;
insert into public.push_tokens (user_id, expo_token, platform) values
  ('00000000-0000-4000-8000-000000000001', 'ExponentPushToken[gone-1]', 'ios'),
  ('00000000-0000-4000-8000-000000000001', 'ExponentPushToken[keep-1]', 'ios');
set local role service_role;
select is(public.forget_push_tokens(array['ExponentPushToken[gone-1]', 'ExponentPushToken[nobody]']), 1,
  'forget_push_tokens reports what it deleted');
select is((select count(*)::int from public.push_tokens where expo_token like 'ExponentPushToken[%-1]'), 1,
  'and deletes only the named tokens');

-- ===== privileges =====
reset role;
select is((select count(*)::int from information_schema.role_table_grants
  where table_schema = 'public' and table_name = 'push_tickets' and grantee in ('anon', 'authenticated')),
  0, 'clients have no privileges on push_tickets');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('record_push_tickets', 'claim_push_receipts', 'forget_push_tokens', 'finish_push_batch')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  0, 'no ticket or batch function is executable by anon or authenticated');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('record_push_tickets', 'claim_push_receipts', 'forget_push_tokens', 'finish_push_batch')
    and has_function_privilege('service_role', p.oid, 'execute')),
  4, 'all four are executable by service_role');

select * from finish();
rollback;
