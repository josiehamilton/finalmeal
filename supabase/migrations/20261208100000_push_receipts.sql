-- Phase 8, Task 2: real push delivery.
--
-- 1. push_tickets: the ticket Expo returned for each delivered message, so its receipt can be read
--    15 minutes later (a receipt is how Expo reports DeviceNotRegistered after the fact).
-- 2. record_push_tickets / claim_push_receipts / forget_push_tokens: the three calls push-dispatch
--    makes about tickets and dead tokens.
-- 3. finish_push_batch accepts `retry`: a row whose every attempt failed for a temporary reason
--    (Expo 429, 5xx or unreachable) goes back to `pending`, and fails for good after 3 attempts.
-- Only service_role (the push-dispatch Edge Function) touches any of this.

create table public.push_tickets (
  id uuid primary key default gen_random_uuid(),
  outbox_id uuid not null references public.push_outbox on delete cascade,
  expo_token text not null,
  ticket_id text not null unique,
  created_at timestamptz not null default now(),
  checked_at timestamptz
);
create index push_tickets_unchecked on public.push_tickets (created_at, id) where checked_at is null;
create index push_tickets_outbox on public.push_tickets (outbox_id);
alter table public.push_tickets enable row level security;
revoke all on public.push_tickets from anon, authenticated;

create function public.record_push_tickets(p_rows jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.push_tickets (outbox_id, expo_token, ticket_id)
  select (r ->> 'outbox_id')::uuid, r ->> 'expo_token', r ->> 'ticket_id'
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  on conflict (ticket_id) do nothing;
$$;

create function public.claim_push_receipts(p_limit integer default 1000)
returns table (ticket_id text, expo_token text)
language sql
security definer
set search_path = ''
as $$
  update public.push_tickets t
  set checked_at = now()
  where t.id in (
    select s.id from public.push_tickets s
    where s.checked_at is null and s.created_at <= now() - interval '15 minutes'
    order by s.created_at, s.id
    limit least(greatest(coalesce(p_limit, 1000), 0), 1000)
    for update skip locked
  )
  returning t.ticket_id, t.expo_token;
$$;

create function public.forget_push_tokens(p_tokens text[])
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.push_tokens
    where expo_token = any (coalesce(p_tokens, '{}'::text[]))
    returning 1
  )
  select count(*)::integer from gone;
$$;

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
    -- Back to the queue while attempts remain; claim_push_batch counts each attempt.
    update public.push_outbox
    set status = case when attempts < 3 then 'pending' else 'failed' end,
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

revoke all on function public.record_push_tickets(jsonb) from public, anon, authenticated;
revoke all on function public.claim_push_receipts(integer) from public, anon, authenticated;
revoke all on function public.forget_push_tokens(text[]) from public, anon, authenticated;
revoke all on function public.finish_push_batch(uuid[], text, text) from public, anon, authenticated;
grant execute on function public.record_push_tickets(jsonb) to service_role;
grant execute on function public.claim_push_receipts(integer) to service_role;
grant execute on function public.forget_push_tokens(text[]) to service_role;
grant execute on function public.finish_push_batch(uuid[], text, text) to service_role;
