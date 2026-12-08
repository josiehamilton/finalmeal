-- Phase 8, Task 3: schedules and push hygiene.
--
-- 1. pg_net, and private.call_function(name): POSTs to /functions/v1/<name> with the service key,
--    both read from Vault (`schedules_project_url`, `schedules_service_key`). With either missing it
--    does nothing, so a stack that never ran `pnpm schedules -- on` stays quiet.
-- 2. Three pg_cron jobs: push-dispatch (every minute), geocode-places (every 5 minutes) and
--    cleanup (03:17 daily).
-- 3. push_outbox.claimed_at / not_before: claim_push_batch re-claims `sending` rows left behind by a
--    dispatch that died (older than 10 minutes; a row with 3 attempts fails instead), and a `retry`
--    row waits 2^attempts minutes before it can be claimed again.
-- 4. push_tokens_for: tokens only for people with a live session (signed out everywhere = no push).
-- 5. run_cleanup(): deletes old queue, ticket, log rows; returns the count per table.

create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault;
create schema if not exists private;

-- ---------------------------------------------------------------- calling an Edge Function
create or replace function private.call_function(p_name text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'schedules_project_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'schedules_service_key';
  if v_url is null or v_key is null then
    return null;
  end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/' || p_name,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_key, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end;
$$;
revoke all on function private.call_function(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- stuck and retried pushes
alter table public.push_outbox
  add column claimed_at timestamptz,
  add column not_before timestamptz;

create or replace function public.claim_push_batch(p_limit integer default 100)
returns setof public.push_outbox
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A dispatch that died leaves rows `sending`. After 10 minutes they are claimed again, unless
  -- they have already used 3 attempts: then they fail for good.
  update public.push_outbox
  set status = 'failed', sent_at = now()
  where status = 'sending'
    and attempts >= 3
    and coalesce(claimed_at, created_at) < now() - interval '10 minutes';

  -- Skip pushes that are no longer wanted among the oldest claimable ones (so a batch is never
  -- used up by stale rows), then claim the oldest ones that are still wanted.
  update public.push_outbox o
  set status = 'skipped'
  from (
    select p.id, p.user_id, p.activity_id
    from public.push_outbox p
    where (p.status = 'pending' and (p.not_before is null or p.not_before <= now()))
       or (p.status = 'sending' and coalesce(p.claimed_at, p.created_at) < now() - interval '10 minutes')
    order by p.created_at, p.id
    limit 500
    for update skip locked
  ) c
  where o.id = c.id and not public._push_still_wanted(c.user_id, c.activity_id);

  return query
  update public.push_outbox o
  set status = 'sending', attempts = o.attempts + 1, claimed_at = now()
  where o.id in (
    select p.id from public.push_outbox p
    where ((p.status = 'pending' and (p.not_before is null or p.not_before <= now()))
        or (p.status = 'sending' and coalesce(p.claimed_at, p.created_at) < now() - interval '10 minutes'))
      and public._push_still_wanted(p.user_id, p.activity_id)
    order by p.created_at, p.id
    limit least(greatest(coalesce(p_limit, 100), 0), 500)
    for update skip locked
  )
  returning o.*;
end;
$$;
revoke all on function public.claim_push_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_push_batch(integer) to service_role;

create or replace function public.finish_push_batch(p_ids uuid[], p_status text, p_sender text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status is null or p_status not in ('sent', 'failed', 'retry') then
    raise exception 'invalid_push_status';
  end if;
  if p_status = 'retry' then
    -- Back to the queue while attempts remain, after a wait of 2^attempts minutes
    -- (attempt 1: 2 minutes, attempt 2: 4 minutes); claim_push_batch counts each attempt.
    update public.push_outbox
    set status = case when attempts < 3 then 'pending' else 'failed' end,
        not_before = case when attempts < 3 then now() + (2 ^ attempts) * interval '1 minute' else not_before end,
        sender = case when attempts < 3 then sender else p_sender end,
        sent_at = case when attempts < 3 then sent_at else now() end
    where id = any (p_ids) and status = 'sending';
  else
    update public.push_outbox
    set status = p_status, sender = p_sender, sent_at = now()
    where id = any (p_ids) and status = 'sending';
  end if;
end;
$$;
revoke all on function public.finish_push_batch(uuid[], text, text) from public, anon, authenticated;
grant execute on function public.finish_push_batch(uuid[], text, text) to service_role;

-- ---------------------------------------------------------------- tokens of signed-in people only
create function public.push_tokens_for(p_user_ids uuid[])
returns table (user_id uuid, expo_token text)
language sql
stable
security definer
set search_path = ''
as $$
  select t.user_id, t.expo_token
  from public.push_tokens t
  where t.user_id = any (coalesce(p_user_ids, '{}'::uuid[]))
    and exists (
      select 1 from auth.sessions s
      where s.user_id = t.user_id and (s.not_after is null or s.not_after > now())
    );
$$;
revoke all on function public.push_tokens_for(uuid[]) from public, anon, authenticated;
grant execute on function public.push_tokens_for(uuid[]) to service_role;

-- ---------------------------------------------------------------- cleanup
create function public.run_cleanup()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outbox integer;
  v_tickets integer;
  v_follow integer;
  v_save integer;
  v_list integer;
begin
  delete from public.push_outbox
  where status in ('sent', 'failed', 'skipped')
    and coalesce(sent_at, created_at) < now() - interval '30 days';
  get diagnostics v_outbox = row_count;
  delete from public.push_tickets where created_at < now() - interval '2 days';
  get diagnostics v_tickets = row_count;
  delete from public.follow_push_log where last_pushed_at < now() - interval '2 days';
  get diagnostics v_follow = row_count;
  delete from public.save_push_log where last_pushed_at < now() - interval '2 days';
  get diagnostics v_save = row_count;
  delete from public.list_save_push_log where last_pushed_at < now() - interval '2 days';
  get diagnostics v_list = row_count;
  return jsonb_build_object(
    'push_outbox', v_outbox,
    'push_tickets', v_tickets,
    'follow_push_log', v_follow,
    'save_push_log', v_save,
    'list_save_push_log', v_list
  );
end;
$$;
revoke all on function public.run_cleanup() from public, anon, authenticated;
grant execute on function public.run_cleanup() to service_role;

-- ---------------------------------------------------------------- the jobs (idempotent by name)
select cron.unschedule(jobid) from cron.job
where jobname in ('push-dispatch', 'geocode-places', 'cleanup');
select cron.schedule('push-dispatch', '* * * * *', $$select private.call_function('push-dispatch')$$);
select cron.schedule('geocode-places', '*/5 * * * *', $$select private.call_function('geocode-places')$$);
select cron.schedule('cleanup', '17 3 * * *', $$select public.run_cleanup()$$);
