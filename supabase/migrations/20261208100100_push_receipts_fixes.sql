-- Phase 8, Task 2 fix round 1: record_push_tickets skips a ticket whose outbox row is already
-- gone (an unfollow, declined request or removed pick cascades push_outbox while a dispatch is
-- in flight) instead of raising a foreign-key error that would leave accepted rows `sending`.
create or replace function public.record_push_tickets(p_rows jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.push_tickets (outbox_id, expo_token, ticket_id)
  select (r ->> 'outbox_id')::uuid, r ->> 'expo_token', r ->> 'ticket_id'
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  join public.push_outbox o on o.id = (r ->> 'outbox_id')::uuid
  on conflict (ticket_id) do nothing;
$$;
revoke all on function public.record_push_tickets(jsonb) from public, anon, authenticated;
grant execute on function public.record_push_tickets(jsonb) to service_role;
