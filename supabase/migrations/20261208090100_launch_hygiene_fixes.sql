-- Launch hygiene fixes (Phase 8, Task 1 review).
-- 1. The search key depends only on the title, so its trigger fires only on insert or when the title is written.
-- 2. mark_missing_places_closed refuses null arguments and reversed boxes.
-- 3. count_missing_places: the dry run the import uses to refuse closing more than 10% of a box at once.

drop trigger shared_lists_set_search_key on public.shared_lists;
create trigger shared_lists_set_search_key before insert or update of title on public.shared_lists
  for each row execute function public.shared_lists_set_search_key();

create or replace function public.mark_missing_places_closed(
  p_release text,
  p_release_date date,
  p_xmin double precision,
  p_ymin double precision,
  p_xmax double precision,
  p_ymax double precision
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if p_release is null or p_release_date is null or p_xmin is null or p_ymin is null
     or p_xmax is null or p_ymax is null or p_xmin > p_xmax or p_ymin > p_ymax then
    raise exception 'invalid_argument';
  end if;
  update public.places p
  set closed_at = p_release_date
  where p.source = 'overture'
    and p.closed_at is null
    and (p.last_seen_release is null or p.last_seen_release <> p_release)
    and extensions.st_x(p.location::extensions.geometry) between p_xmin and p_xmax
    and extensions.st_y(p.location::extensions.geometry) between p_ymin and p_ymax;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

create function public.count_missing_places(
  p_release text,
  p_xmin double precision,
  p_ymin double precision,
  p_xmax double precision,
  p_ymax double precision
)
returns table (open_total integer, would_close integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_release is null or p_xmin is null or p_ymin is null or p_xmax is null or p_ymax is null
     or p_xmin > p_xmax or p_ymin > p_ymax then
    raise exception 'invalid_argument';
  end if;
  return query
  select count(*)::integer,
         (count(*) filter (where p.last_seen_release is null or p.last_seen_release <> p_release))::integer
  from public.places p
  where p.source = 'overture'
    and p.closed_at is null
    and extensions.st_x(p.location::extensions.geometry) between p_xmin and p_xmax
    and extensions.st_y(p.location::extensions.geometry) between p_ymin and p_ymax;
end;
$$;
revoke all on function public.count_missing_places(text, double precision, double precision, double precision, double precision) from public, anon, authenticated;
grant execute on function public.count_missing_places(text, double precision, double precision, double precision, double precision) to service_role;
