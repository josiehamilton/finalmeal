-- Shared lists fixes (Phase 6, task 2, review round 1): no-op writes leave updated_at alone, notes
-- trim all whitespace, an exhausted slug search is not a rate limit, and a private owner's slug
-- ends in 8 hex characters from gen_random_bytes. Same signatures as before.

create function public._clean_list_note(p_note text)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select nullif(regexp_replace(coalesce(p_note, ''), '^\s+|\s+$', '', 'g'), '');
$$;
revoke all on function public._clean_list_note(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- share_list
create or replace function public.share_list(p_filter jsonb, p_title text, p_note text default null)
returns table (
  id uuid,
  slug text,
  title text,
  note text,
  filter jsonb,
  is_active boolean,
  pick_count integer,
  place_count integer,
  final_count integer,
  updated_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_filter jsonb;
  v_title text;
  v_note text := public._clean_list_note(p_note);
  v_private boolean;
  v_id uuid;
  v_base text;
  v_cand text;
  v_i integer := 0;
  v_key text;
  v_ids text[];
  v_kind text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select (visibility = 'private') into v_private from public.profiles where profiles.id = v_uid;
  if v_private is null then
    raise exception 'profile_not_found';
  end if;

  v_filter := public._normalize_list_filter(p_filter);
  if v_filter is null then
    raise exception 'invalid_list_filter';
  end if;
  -- Every tag must be a tag of that kind; personal ones must be the caller's own.
  foreach v_key in array array['food_type_tag_ids', 'dietary_tag_ids', 'personal_tag_ids'] loop
    if v_filter ? v_key then
      v_kind := case v_key when 'food_type_tag_ids' then 'food_type'
                           when 'dietary_tag_ids' then 'dietary' else 'personal' end;
      select array_agg(value) into v_ids from jsonb_array_elements_text(v_filter -> v_key);
      if (select count(*) from public.tags t
          where t.id::text = any (v_ids) and t.kind::text = v_kind
            and (case when v_kind = 'personal' then t.owner_id = v_uid else t.owner_id is null end))
         <> cardinality(v_ids) then
        raise exception 'invalid_list_filter';
      end if;
    end if;
  end loop;
  v_title := public._clean_list_title(p_title);

  perform pg_advisory_xact_lock(hashtextextended('share_list:' || v_uid::text, 0));

  -- The same filter again: reuse the active list instead of making another link.
  select l.id into v_id
  from public.shared_lists l
  where l.owner_id = v_uid and l.is_active and l.filter is not distinct from v_filter
  order by l.created_at
  limit 1;
  if v_id is not null then
    -- a repeat with nothing new changes nothing (so updated_at stays)
    update public.shared_lists l
    set title = v_title, note = case when p_note is null then l.note else v_note end
    where l.id = v_id
      and (l.title, l.note) is distinct from (v_title, case when p_note is null then l.note else v_note end);
    return query select * from public._owner_list(v_id);
    return;
  end if;

  if (select count(*) from public.shared_lists l
      where l.owner_id = v_uid and l.created_at > now() - interval '24 hours') >= 30 then
    raise exception 'list_limit';
  end if;

  v_base := public._list_slug_base(v_title);
  loop
    v_i := v_i + 1;
    if v_i > 300 then
      -- Unreachable in practice (65 000+ hex endings, then 36^6 random ones); not a rate limit.
      raise exception 'slug_exhausted';
    end if;
    if v_private and v_i <= 100 then
      v_cand := v_base || '-' || encode(extensions.gen_random_bytes(4), 'hex');
    elsif not v_private and v_i = 1 then
      v_cand := v_base;
    elsif not v_private and v_i <= 99 then
      v_cand := v_base || '-' || v_i;
    else
      v_cand := v_base || '-' || (
        select string_agg(substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + floor(random() * 36)::integer, 1), '')
        from generate_series(1, 6));
    end if;
    if exists (select 1 from public.shared_lists l
               where l.slug operator(extensions.=) v_cand::extensions.citext) then
      continue;
    end if;
    begin
      insert into public.shared_lists (owner_id, slug, title, note, filter)
      values (v_uid, v_cand::extensions.citext, v_title, v_note, v_filter)
      returning shared_lists.id into v_id;
      exit;
    exception when unique_violation then
      continue; -- someone took the slug a moment ago: try the next one
    end;
  end loop;
  return query select * from public._owner_list(v_id);
end;
$$;

-- ---------------------------------------------------------------- update_shared_list
create or replace function public.update_shared_list(
  p_list_id uuid,
  p_title text default null,
  p_note text default null,
  p_clear_note boolean default false,
  p_is_active boolean default null
)
returns table (
  id uuid,
  slug text,
  title text,
  note text,
  filter jsonb,
  is_active boolean,
  pick_count integer,
  place_count integer,
  final_count integer,
  updated_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_title text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.shared_lists l where l.id = p_list_id and l.owner_id = v_uid) then
    raise exception 'list_not_found';
  end if;
  if p_title is not null then
    v_title := public._clean_list_title(p_title);
  end if;
  update public.shared_lists l
  set title = coalesce(v_title, l.title),
      note = case when p_clear_note then null
                  when p_note is not null then public._clean_list_note(p_note)
                  else l.note end,
      is_active = coalesce(p_is_active, l.is_active)
  where l.id = p_list_id
    and (l.title, l.note, l.is_active) is distinct from (
      coalesce(v_title, l.title),
      case when p_clear_note then null
           when p_note is not null then public._clean_list_note(p_note)
           else l.note end,
      coalesce(p_is_active, l.is_active));
  return query select * from public._owner_list(p_list_id);
end;
$$;

