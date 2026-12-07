-- Abuse limits, fixes (Phase 7, Task 5 review).
--  1. The storage cap count no longer takes a person: public._folder_object_count(bucket, uid) was
--     callable over RPC for anyone's uid. private.my_folder_object_count(bucket) counts only the
--     caller's own folder, and lives in the unexposed `private` schema.
--  2. _set_pick_tags de-duplicates personal tag names by public.tag_slug, the same rule
--     create_personal_tag uses to decide two names are one tag.

create function private.my_folder_object_count(p_bucket text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from storage.objects o
  where o.bucket_id = p_bucket and o.name like (select auth.uid())::text || '/%';
$$;
revoke all on function private.my_folder_object_count(text) from public, anon;
grant execute on function private.my_folder_object_count(text) to authenticated;

drop policy avatars_insert_own on storage.objects;
create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ ('^' || (select auth.uid())::text || '/avatar-[0-9]+\.jpg$')
    and exists (select 1 from public.profiles where id = (select auth.uid()))
    and private.my_folder_object_count('avatars') < 3
  );

drop policy pick_photos_insert_own on storage.objects;
create policy pick_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pick-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ ('^' || (select auth.uid())::text || '/pick-[0-9]+\.jpg$')
    and exists (select 1 from public.profiles where id = (select auth.uid()))
    and private.my_folder_object_count('pick-photos') < 1000
  );

drop function public._folder_object_count(text, uuid);

create or replace function public._set_pick_tags(p_pick_id uuid, p_tag_ids uuid[], p_personal_tags text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_name text;
  v_tag public.tags;
  v_names text[];
begin
  select coalesce(array_agg(distinct t), '{}') into v_ids
  from unnest(coalesce(p_tag_ids, '{}')) as t
  where t is not null;
  select coalesce(array_agg(distinct public.tag_slug(btrim(regexp_replace(n, '\s+', ' ', 'g')))), '{}')
  into v_names
  from unnest(coalesce(p_personal_tags, '{}')) as n
  where n is not null and btrim(n) <> '';
  if cardinality(v_ids) > 10 or cardinality(v_names) > 10 then
    raise exception 'too_many_tags';
  end if;
  -- A tag with no owner is a global one (the tags table forbids a personal tag without an owner).
  if cardinality(v_ids) > 0
     and (select count(*) from public.tags where id = any (v_ids) and owner_id is null) <> cardinality(v_ids)
  then
    raise exception 'invalid_tag';
  end if;

  delete from public.pick_tags where pick_id = p_pick_id;
  insert into public.pick_tags (pick_id, tag_id) select p_pick_id, unnest(v_ids);

  foreach v_name in array coalesce(p_personal_tags, '{}') loop
    if v_name is null or btrim(v_name) = '' then
      continue;
    end if;
    v_tag := public.create_personal_tag(v_name);
    insert into public.pick_tags (pick_id, tag_id) values (p_pick_id, v_tag.id)
    on conflict do nothing;
  end loop;
end;
$$;
