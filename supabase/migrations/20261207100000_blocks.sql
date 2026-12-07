-- Phase 7, Task 2: blocks are written only through functions.
--
--   1. block_user(p_user_id) records the block and deletes every follow (active or requested)
--      between the two people, in both directions. It takes follow_user's advisory lock for both
--      people (in uuid order, so two people blocking each other cannot deadlock): a follow by
--      either side cannot slip in between the check and the delete. It is idempotent and writes
--      no activity, notification or push.
--   2. unblock_user(p_user_id) removes the caller's block; it never restores follows.
--   3. get_blocked_accounts() lists the people the caller has blocked, newest first.
--   4. Clients can only read their own block rows (blocks_select_own); insert, update and delete
--      are revoked.

create function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_block_self';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'profile_not_found';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'profile_unavailable';
  end if;

  -- follow_user's lock for each person, always smaller uuid first.
  perform pg_advisory_xact_lock(hashtextextended('follow_user:' || least(v_uid, p_user_id)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('follow_user:' || greatest(v_uid, p_user_id)::text, 0));

  insert into public.blocks (blocker_id, blocked_id) values (v_uid, p_user_id)
  on conflict do nothing;

  delete from public.follows
  where (follower_id = v_uid and followee_id = p_user_id)
     or (follower_id = p_user_id and followee_id = v_uid);
end;
$$;

create function public.unblock_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  delete from public.blocks where blocker_id = v_uid and blocked_id = p_user_id;
end;
$$;

create function public.get_blocked_accounts()
returns table (id uuid, username text, display_name text, avatar_path text, blocked_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  return query
  select p.id, p.username::text, p.display_name, p.avatar_path, b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = v_uid
  order by b.created_at desc, p.username;
end;
$$;

revoke all on function public.block_user(uuid) from public, anon;
revoke all on function public.unblock_user(uuid) from public, anon;
revoke all on function public.get_blocked_accounts() from public, anon;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;
grant execute on function public.get_blocked_accounts() to authenticated;

drop policy blocks_own on public.blocks;
create policy blocks_select_own on public.blocks
  for select to authenticated
  using (blocker_id = (select auth.uid()));
revoke insert, update, delete on public.blocks from anon, authenticated;
