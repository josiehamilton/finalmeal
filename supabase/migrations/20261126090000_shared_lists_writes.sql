-- Shared lists (Phase 6, task 2): written only through functions, readable slugs, live counts.
-- The filter normal form and the slug rules mirror packages/core/src/lists.ts (parseListFilter and
-- slugifyListTitle); supabase/tests/database/shared_lists.test.sql repeats every row of
-- packages/core/src/list-cases.ts against these two functions.

-- ---------------------------------------------------------------- filter normal form
-- The normal form of a list filter, or null when it is invalid. Needs no tables (tag ownership is
-- checked by share_list). Arrays are counted before de-duplication.
create function public._normalize_list_filter(p jsonb)
returns jsonb
language plpgsql
immutable
security definer
set search_path = ''
as $$
declare
  v_scope text;
  v_out jsonb;
  v_key text;
  v_arr jsonb;
  v_el jsonb;
  v_s text;
  v_vals text[];
  v_clean text[];
  v_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return null;
  end if;
  if exists (
    select 1 from jsonb_object_keys(p) k
    where k not in ('scope', 'cities', 'food_type_tag_ids', 'dietary_tag_ids', 'personal_tag_ids', 'tiers')
  ) then
    return null;
  end if;
  if jsonb_typeof(p -> 'scope') is distinct from 'string' then
    return null;
  end if;
  v_scope := p ->> 'scope';
  if v_scope not in ('final_five', 'everything', 'custom') then
    return null;
  end if;
  v_out := jsonb_build_object('scope', v_scope);

  foreach v_key in array array['cities', 'food_type_tag_ids', 'dietary_tag_ids', 'personal_tag_ids', 'tiers'] loop
    if not (p ? v_key) then
      continue;
    end if;
    v_arr := p -> v_key;
    if jsonb_typeof(v_arr) <> 'array' or jsonb_array_length(v_arr) > 20 then
      return null;
    end if;
    v_vals := '{}';
    for v_el in select value from jsonb_array_elements(v_arr) loop
      if jsonb_typeof(v_el) <> 'string' then
        return null;
      end if;
      v_s := v_el #>> '{}';
      if v_key = 'cities' then
        if char_length(v_s) < 1 or char_length(v_s) > 200
           or v_s ~ '[\u0001-\u001f\u007f-\u009f]'
           or cardinality(string_to_array(v_s, '|')) <> 3
           or split_part(v_s, '|', 1) !~ '[^ ]' then
          return null;
        end if;
      elsif v_key = 'tiers' then
        if v_s not in ('final', 'honorable') then
          return null;
        end if;
      else
        v_s := translate(v_s, 'ABCDEF', 'abcdef');
        if v_s !~ v_uuid then
          return null;
        end if;
      end if;
      v_vals := v_vals || v_s;
    end loop;
    select coalesce(array_agg(x order by x collate "C"), '{}')
      into v_clean
      from (select distinct m as x from unnest(v_vals) m) t;
    if cardinality(v_clean) = 0 then
      continue;
    end if;
    if v_key = 'tiers' and cardinality(v_clean) >= 2 then
      continue;
    end if;
    v_out := v_out || jsonb_build_object(v_key, to_jsonb(v_clean));
  end loop;

  if v_scope <> 'custom' then
    if (select count(*) from jsonb_object_keys(v_out)) > 1 then
      return null;
    end if;
    return v_out;
  end if;
  if (select count(*) from jsonb_object_keys(v_out)) = 1 then
    return '{"scope":"everything"}'::jsonb;
  end if;
  return v_out;
end;
$$;

-- ---------------------------------------------------------------- slug base
-- Lower-cased ASCII slug of a title: letters NFKD does not decompose are folded first, then NFKD,
-- marks stripped, ASCII lower-case, apostrophes dropped, runs of anything else become one hyphen.
create function public._list_slug_base(p_title text)
returns text
language plpgsql
immutable
security definer
set search_path = ''
as $$
declare
  s text := coalesce(p_title, '');
  v_cut integer;
begin
  s := translate(s, 'ØøĐđÐðŁłı', 'oodddllli');
  s := replace(s, 'ß', 'ss');
  s := replace(s, 'ẞ', 'ss');
  s := replace(s, 'Æ', 'ae');
  s := replace(s, 'æ', 'ae');
  s := replace(s, 'Œ', 'oe');
  s := replace(s, 'œ', 'oe');
  s := replace(s, 'Þ', 'th');
  s := replace(s, 'þ', 'th');
  s := normalize(s, NFKD);
  s := regexp_replace(s, '[' || chr(768) || '-' || chr(879) || ']', '', 'g');
  s := translate(s, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz');
  s := translate(s, '''' || chr(8216) || chr(8217) || chr(700), '');
  s := regexp_replace(s, '[^a-z0-9]+', '-', 'g');
  s := btrim(s, '-');
  if char_length(s) > 50 then
    -- the position of the last hyphen within the first 51 characters
    v_cut := char_length(regexp_replace(left(s, 51), '[^-]*$', ''));
    if v_cut > 0 then
      s := left(s, v_cut - 1);
    else
      s := left(s, 50);
    end if;
    s := btrim(s, '-');
  end if;
  if char_length(s) < 3 then
    return 'list';
  end if;
  return s;
end;
$$;

-- ---------------------------------------------------------------- evaluation
-- The owner's picks that match a (normal-form) filter. Personal tags count only when they are
-- the owner's own; food type and dietary only when global.
create function public._list_pick_ids(p_owner uuid, p_filter jsonb)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select k.id
  from public.picks k
  join public.dishes d on d.id = k.dish_id
  join public.places pl on pl.id = d.place_id
  where k.user_id = p_owner
    and (
      p_filter ->> 'scope' = 'everything'
      or (p_filter ->> 'scope' = 'final_five' and k.tier = 'final')
      or (
        p_filter ->> 'scope' = 'custom'
        and (not (p_filter ? 'tiers') or k.tier::text in (select jsonb_array_elements_text(p_filter -> 'tiers')))
        and (not (p_filter ? 'cities')
          or (pl.city || '|' || coalesce(pl.region, '') || '|' || pl.country)
             in (select jsonb_array_elements_text(p_filter -> 'cities')))
        and (not (p_filter ? 'food_type_tag_ids') or exists (
          select 1 from public.pick_tags pt join public.tags t on t.id = pt.tag_id
          where pt.pick_id = k.id and t.kind = 'food_type' and t.owner_id is null
            and t.id::text in (select jsonb_array_elements_text(p_filter -> 'food_type_tag_ids'))))
        and (not (p_filter ? 'dietary_tag_ids') or exists (
          select 1 from public.pick_tags pt join public.tags t on t.id = pt.tag_id
          where pt.pick_id = k.id and t.kind = 'dietary' and t.owner_id is null
            and t.id::text in (select jsonb_array_elements_text(p_filter -> 'dietary_tag_ids'))))
        and (not (p_filter ? 'personal_tag_ids') or exists (
          select 1 from public.pick_tags pt join public.tags t on t.id = pt.tag_id
          where pt.pick_id = k.id and t.kind = 'personal' and t.owner_id = p_owner
            and t.id::text in (select jsonb_array_elements_text(p_filter -> 'personal_tag_ids'))))
      )
    );
$$;

create function public._list_counts(p_owner uuid, p_filter jsonb)
returns table (
  pick_count integer,
  place_count integer,
  final_count integer,
  honorable_count integer,
  last_change timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer,
         count(distinct d.place_id)::integer,
         (count(*) filter (where k.tier = 'final'))::integer,
         (count(*) filter (where k.tier = 'honorable'))::integer,
         max(k.updated_at)
  from public.picks k
  join public.dishes d on d.id = k.dish_id
  where k.id in (select public._list_pick_ids(p_owner, p_filter));
$$;

-- The row every owner function returns.
create function public._owner_list(p_list_id uuid)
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
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.slug::text, l.title, l.note, l.filter, l.is_active,
         c.pick_count, c.place_count, c.final_count,
         greatest(l.updated_at, c.last_change), l.created_at
  from public.shared_lists l
  cross join lateral public._list_counts(l.owner_id, l.filter) c
  where l.id = p_list_id;
$$;

-- ---------------------------------------------------------------- table rules
alter table public.shared_lists
  add constraint shared_lists_filter_normal
  check (public._normalize_list_filter(filter) is not distinct from filter);
create index shared_lists_owner_created on public.shared_lists (owner_id, created_at desc);

-- Lists are written only through share_list / update_shared_list; read only by their owner here
-- (everyone else reads through functions).
drop policy shared_lists_select on public.shared_lists;
drop policy shared_lists_insert_own on public.shared_lists;
drop policy shared_lists_update_own on public.shared_lists;
drop policy shared_lists_delete_own on public.shared_lists;
create policy shared_lists_select_own on public.shared_lists
  for select to authenticated
  using (owner_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.shared_lists from anon, authenticated;
revoke select on public.shared_lists from anon;

-- ---------------------------------------------------------------- title helper
create function public._clean_list_title(p_title text)
returns text
language plpgsql
immutable
security definer
set search_path = ''
as $$
declare
  v text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
begin
  if char_length(v) < 1 or char_length(v) > 80 then
    raise exception 'invalid_list_title';
  end if;
  return v;
end;
$$;

-- ---------------------------------------------------------------- share_list
create function public.share_list(p_filter jsonb, p_title text, p_note text default null)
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
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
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
    update public.shared_lists l
    set title = v_title, note = case when p_note is null then l.note else v_note end
    where l.id = v_id;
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
      raise exception 'list_limit';
    end if;
    if v_private and v_i <= 100 then
      v_cand := v_base || '-' || lpad(to_hex((random() * 65535)::integer), 4, '0');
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
create function public.update_shared_list(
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
                  when p_note is not null then nullif(btrim(p_note), '')
                  else l.note end,
      is_active = coalesce(p_is_active, l.is_active)
  where l.id = p_list_id;
  return query select * from public._owner_list(p_list_id);
end;
$$;

-- ---------------------------------------------------------------- get_my_lists
create function public.get_my_lists()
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
language sql
stable
security definer
set search_path = ''
as $$
  select o.*
  from public.shared_lists l
  cross join lateral public._owner_list(l.id) o
  where l.owner_id = auth.uid()
  order by l.created_at desc, l.id;
$$;

-- ---------------------------------------------------------------- grants
revoke all on function public._normalize_list_filter(jsonb) from public, anon, authenticated;
revoke all on function public._list_slug_base(text) from public, anon, authenticated;
revoke all on function public._list_pick_ids(uuid, jsonb) from public, anon, authenticated;
revoke all on function public._list_counts(uuid, jsonb) from public, anon, authenticated;
revoke all on function public._owner_list(uuid) from public, anon, authenticated;
revoke all on function public._clean_list_title(text) from public, anon, authenticated;
revoke all on function public.share_list(jsonb, text, text) from public, anon;
revoke all on function public.update_shared_list(uuid, text, text, boolean, boolean) from public, anon;
revoke all on function public.get_my_lists() from public, anon;
grant execute on function public.share_list(jsonb, text, text) to authenticated;
grant execute on function public.update_shared_list(uuid, text, text, boolean, boolean) to authenticated;
grant execute on function public.get_my_lists() to authenticated;
