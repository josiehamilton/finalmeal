-- Phase 7, Task 2 fix: blocking also removes the follow activities between the two people.
--
-- block_user deleted the follows but left their activities (followed, follow_requested,
-- follow_accepted) and, by cascade, the notifications and queued pushes. They were hidden while
-- the block lasted but came back on unblock, as stale "started following you" items and a
-- possible push for a request that no longer exists. unfollow_user and declining a request already
-- delete these activities for the same reason. Same signature, grants and lock order as before.

create or replace function public.block_user(p_user_id uuid)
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

  -- Their notifications and queued pushes go with the activities (cascade).
  delete from public.activities
  where type in ('followed', 'follow_requested', 'follow_accepted')
    and ((actor_id = v_uid and target_user_id = p_user_id)
      or (actor_id = p_user_id and target_user_id = v_uid));
end;
$$;
