begin;
create extension if not exists pgtap with schema extensions;

select plan(42);

-- Schedules and push hygiene (Phase 8, Task 3). Runs on the dev seed; rolls back.
-- Josie ...0001 and Mike ...0002. The activities and outbox rows are inserted by hand.

-- ===== the jobs =====
select is((select schedule from cron.job where jobname = 'push-dispatch'), '* * * * *', 'push-dispatch runs every minute');
select is((select schedule from cron.job where jobname = 'geocode-places'), '*/5 * * * *', 'geocode-places runs every 5 minutes');
select is((select schedule from cron.job where jobname = 'cleanup'), '17 3 * * *', 'cleanup runs at 03:17');
select is((select command from cron.job where jobname = 'cleanup'), 'select public.run_cleanup()', 'cleanup calls run_cleanup');
select is((select command from cron.job where jobname = 'push-dispatch'), $$select private.call_function('push-dispatch')$$, 'push-dispatch calls call_function');
select is((select command from cron.job where jobname = 'geocode-places'), $$select private.call_function('geocode-places')$$, 'geocode-places calls call_function');
select is((select count(*)::int from cron.job where jobname in ('push-dispatch', 'geocode-places', 'cleanup')), 3, 'each job exists once');

-- ===== call_function =====
select is((select count(*)::int from vault.decrypted_secrets where name like 'schedules\_%'), 0, 'no schedules secrets on a quiet stack');
select is(private.call_function('push-dispatch'), null, 'with no secrets call_function returns null');
select is((select count(*)::int from net.http_request_queue), 0, 'and queues no request');

select vault.create_secret('http://example.test:8000/', 'schedules_project_url');
select vault.create_secret('test-service-key', 'schedules_service_key');
select isnt(private.call_function('push-dispatch'), null, 'with both secrets it returns a request id');
select is((select count(*)::int from net.http_request_queue), 1, 'and queues one request');
select is((select url from net.http_request_queue limit 1), 'http://example.test:8000/functions/v1/push-dispatch',
  'to <url>/functions/v1/<name>');
select is((select headers ->> 'Authorization' from net.http_request_queue limit 1), 'Bearer test-service-key',
  'with the service key as bearer');
delete from vault.secrets where name = 'schedules_service_key';
select is(private.call_function('geocode-places'), null, 'with one secret missing it does nothing');

-- ===== fixtures =====
create temp table fx (act uuid, o1 uuid, o2 uuid, o3 uuid, o4 uuid, o5 uuid);
insert into fx select gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid();
insert into public.activities (id, actor_id, type, target_user_id)
select act, '00000000-0000-4000-8000-000000000002', 'followed', '00000000-0000-4000-8000-000000000001' from fx;
insert into public.push_outbox (id, user_id, activity_id, title, body, status, attempts, claimed_at)
select o1, '00000000-0000-4000-8000-000000000001'::uuid, act, 'Final Meal', 'stale', 'sending', 1, now() - interval '11 minutes' from fx
union all select o2, '00000000-0000-4000-8000-000000000001', act, 'Final Meal', 'fresh', 'sending', 1, now() - interval '2 minutes' from fx
union all select o3, '00000000-0000-4000-8000-000000000001', act, 'Final Meal', 'stale3', 'sending', 3, now() - interval '11 minutes' from fx
union all select o4, '00000000-0000-4000-8000-000000000001', act, 'Final Meal', 'waiting', 'pending', 1, null from fx
union all select o5, '00000000-0000-4000-8000-000000000001', act, 'Final Meal', 'ready', 'pending', 0, null from fx;
update public.push_outbox set not_before = now() + interval '1 minute' where id = (select o4 from fx);

grant select on fx to service_role;
set local role service_role;

-- ===== stuck and waiting rows =====
create temp table claimed on commit drop as select id from public.claim_push_batch(100);
grant select on claimed to service_role;
select ok((select o1 from fx) in (select id from claimed), 'a sending row claimed 11 minutes ago is claimed again');
select is((select attempts from public.push_outbox where id = (select o1 from fx)), 2, 'and the claim counts an attempt');
select ok((select claimed_at > now() - interval '1 minute' from public.push_outbox where id = (select o1 from fx)), 'and sets claimed_at');
select ok((select o2 from fx) not in (select id from claimed), 'a sending row claimed 2 minutes ago is left alone');
select is((select status from public.push_outbox where id = (select o3 from fx)), 'failed', 'a stale row with 3 attempts becomes failed');
select ok((select o3 from fx) not in (select id from claimed), 'and is not claimed');
select ok((select o4 from fx) not in (select id from claimed), 'a pending row whose not_before is in the future waits');
select ok((select o5 from fx) in (select id from claimed), 'a pending row without not_before is claimed');
select is((select status from public.push_outbox where id = (select o5 from fx)), 'sending', 'and is sending');

-- retry backoff
select public.finish_push_batch(array[(select o1 from fx)], 'retry', 'expo');
select is((select status from public.push_outbox where id = (select o1 from fx)), 'pending', 'retry at attempt 2 goes back to pending');
select ok((select not_before between now() + interval '3 minutes 50 seconds' and now() + interval '4 minutes 10 seconds'
  from public.push_outbox where id = (select o1 from fx)), 'waiting 4 minutes (2^2)');
select is((select count(*)::int from public.claim_push_batch(100) where id = (select o1 from fx)), 0, 'a waiting retry is not claimed');
reset role;
update public.push_outbox set not_before = now() - interval '1 second' where id = (select o1 from fx);
set local role service_role;
select is((select count(*)::int from public.claim_push_batch(100) where id = (select o1 from fx)), 1, 'it is claimed once the wait is over');

-- attempt 1 waits 2 minutes
reset role;
update public.push_outbox set status = 'sending', attempts = 1, not_before = null where id = (select o2 from fx);
set local role service_role;
select public.finish_push_batch(array[(select o2 from fx)], 'retry', 'expo');
select ok((select not_before between now() + interval '1 minute 50 seconds' and now() + interval '2 minutes 10 seconds'
  from public.push_outbox where id = (select o2 from fx)), 'attempt 1 waits 2 minutes (2^1)');
select is((select status from public.push_outbox where id = (select o2 from fx)), 'pending', 'and goes back to pending');

-- ===== tokens of people with a live session =====
reset role;
insert into public.push_tokens (user_id, expo_token, platform) values
  ('00000000-0000-4000-8000-000000000001', 'ExponentPushToken[live-1]', 'ios'),
  ('00000000-0000-4000-8000-000000000002', 'ExponentPushToken[dead-2]', 'ios');
insert into auth.sessions (id, user_id, not_after) values
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', now() - interval '1 hour');
set local role service_role;
select is((select array_agg(expo_token) from public.push_tokens_for(array[
  '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002']::uuid[])),
  array['ExponentPushToken[live-1]'], 'push_tokens_for drops a person whose sessions are all expired');
reset role;
update auth.sessions set not_after = now() + interval '1 day' where user_id = '00000000-0000-4000-8000-000000000002';
set local role service_role;
select is((select count(*)::int from public.push_tokens_for(array['00000000-0000-4000-8000-000000000002']::uuid[])), 1,
  'a session that has not expired yet counts');

-- ===== run_cleanup =====
reset role;
delete from public.push_outbox;
insert into public.push_outbox (id, user_id, activity_id, title, body, status, created_at, sent_at)
select gen_random_uuid(), '00000000-0000-4000-8000-000000000001'::uuid, act, 'Final Meal', x.b, x.s, now() - x.age, x.sent
from fx, (values
  ('old-sent', 'sent', interval '31 days', now() - interval '31 days'),
  ('old-failed', 'failed', interval '31 days', now() - interval '31 days'),
  ('old-skipped', 'skipped', interval '31 days', null::timestamptz),
  ('new-sent', 'sent', interval '29 days', now() - interval '29 days'),
  ('old-created-new-sent', 'sent', interval '40 days', now() - interval '1 day'),
  ('old-pending', 'pending', interval '31 days', null::timestamptz)
) as x(b, s, age, sent);
insert into public.push_tickets (outbox_id, expo_token, ticket_id, created_at)
select (select id from public.push_outbox where body = 'new-sent'), 't', x.tk, now() - x.age
from (values ('tk-old', interval '3 days'), ('tk-fresh', interval '1 day')) as x(tk, age);
insert into public.follow_push_log values
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', now() - interval '1 day');
insert into public.save_push_log (actor_id, pick_id, last_pushed_at)
select '00000000-0000-4000-8000-000000000002', id, case when rn = 1 then now() - interval '3 days' else now() - interval '1 day' end
from (select id, row_number() over (order by id) rn from public.picks limit 2) p;
insert into public.list_save_push_log (actor_id, list_id, last_pushed_at)
select a, (select id from public.shared_lists order by id limit 1), t
from (values ('00000000-0000-4000-8000-000000000002'::uuid, now() - interval '3 days'),
             ('00000000-0000-4000-8000-000000000001'::uuid, now() - interval '1 day')) v(a, t);

set local role service_role;
create temp table cleaned on commit drop as select public.run_cleanup() as r;
grant select on cleaned to service_role;
select is((select r ->> 'push_outbox' from cleaned), '3', 'run_cleanup deletes sent, failed and skipped rows older than 30 days');
select is((select array_agg(body order by body) from public.push_outbox),
  array['new-sent', 'old-created-new-sent', 'old-pending'], 'and keeps newer, recently sent and pending ones');
select is((select r ->> 'push_tickets' from cleaned), '1', 'it deletes tickets older than 2 days');
select is((select array_agg(ticket_id) from public.push_tickets), array['tk-fresh'], 'and keeps the fresh ticket');
select is((select r ->> 'follow_push_log' from cleaned), '1', 'it deletes old follow log rows');
select is((select r ->> 'save_push_log' from cleaned), '1', 'it deletes old save log rows');
select is((select r ->> 'list_save_push_log' from cleaned), '1', 'it deletes old list save log rows');

-- ===== privileges =====
reset role;
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname, p.proname) in (('private', 'call_function'), ('public', 'run_cleanup'), ('public', 'push_tokens_for'),
    ('public', 'claim_push_batch'), ('public', 'finish_push_batch'))
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  0, 'clients execute none of the schedule functions');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname, p.proname) in (('public', 'run_cleanup'), ('public', 'push_tokens_for'))
    and has_function_privilege('service_role', p.oid, 'execute')), 2, 'service_role runs run_cleanup and push_tokens_for');
select is(has_function_privilege('service_role', 'private.call_function(text)', 'execute'), false, 'service_role cannot run call_function');

select * from finish();
rollback;
