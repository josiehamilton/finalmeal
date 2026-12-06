-- Phase 6 final review: save_list stores the via fields the way save_dish does (spec section 4).
-- via_pick_id and via_user_id are null when the owner's pick was not visible to the saver at save
-- time (a private owner the saver does not follow). Everything else in the function is unchanged
-- from 20261126100000_shared_lists_reads.sql.
create or replace function public.save_list(p_slug text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_list public.shared_lists;
  v_n integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'profile_not_found';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('save_dish:' || v_uid::text, 0));

  v_list := public._visible_list(v_uid, p_slug);
  if v_list.owner_id = v_uid then
    return 0;
  end if;

  with todo as (
    select distinct on (k.dish_id) k.dish_id, k.id as pick_id
    from public._list_pick_ids(v_list.owner_id, v_list.filter) x(id)
    join public.picks k on k.id = x.id
    join public.dishes d on d.id = k.dish_id and d.merged_into_id is null
    where not exists (select 1 from public.saves s where s.user_id = v_uid and s.dish_id = k.dish_id)
    order by k.dish_id, k.created_at, k.id
  ),
  ins as (
    insert into public.saves (user_id, dish_id, via_pick_id, via_user_id)
    select v_uid, t.dish_id,
      case when public._can_see(v_uid, v_list.owner_id) then t.pick_id end,
      case when public._can_see(v_uid, v_list.owner_id) then v_list.owner_id end
    from todo t
    returning 1
  )
  select count(*)::integer into v_n from ins;

  if v_n > 0 then
    insert into public.activities (actor_id, type, list_id)
    values (v_uid, 'saved_from_list', v_list.id);
  end if;
  return v_n;
end;
$$;

-- create or replace keeps the existing grants; restate them so the file stands alone.
revoke all on function public.save_list(text) from public, anon;
grant execute on function public.save_list(text) to authenticated;
