begin;
create extension if not exists pgtap with schema extensions;

select plan(31);

-- Launch hygiene (Phase 8, Task 1): the indexed list search key and closing places that a later
-- Overture release no longer has. Runs on the dev seed: Josie ...0001 (public, list josies-vancouver),
-- Mike ...0002. Everything rolls back with the transaction.

create function public.test_login(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

-- ---------------------------------------------------------------- list search key
select has_column('public', 'shared_lists', 'search_key', 'shared_lists.search_key exists');
select has_index('public', 'shared_lists', 'shared_lists_search_key_trgm', 'the trigram index exists');
select is((select indexdef like '%gin%gin_trgm_ops%' from pg_indexes where indexname = 'shared_lists_search_key_trgm'),
  true, 'and it is a trigram GIN index on search_key');
select is((select search_key from public.shared_lists where slug = 'josies-vancouver'),
  public.normalize_dish_name((select title from public.shared_lists where slug = 'josies-vancouver')),
  'every existing list has its normalised title as the key');

update public.shared_lists set title = 'Zürich Fondues' where slug = 'josies-vancouver';
select is((select search_key from public.shared_lists where slug = 'josies-vancouver'),
  public.normalize_dish_name('Zürich Fondues'), 'search_key follows a title update');

-- a list whose title is 80 characters, to prove the 100-character cut on the query
update public.shared_lists
set title = left('Apricot marmalade breakfast toast butter honey croissant pastry brioche sourdough loaf', 80)
where slug = 'josies-vancouver';
select is(char_length((select title from public.shared_lists where slug = 'josies-vancouver')), 80, 'the long title is 80 characters');

select public.test_login('00000000-0000-4000-8000-000000000001');
set local role authenticated;

-- the title (80 chars), 20 more characters, then 900 of other words: without the cap the trigram
-- similarity is about 0.08 and the list is not found; with it, about 0.8
select is(
  (select slug from public.search_shared_lists(
    left('Apricot marmalade breakfast toast butter honey croissant pastry brioche sourdough loaf', 80)
    || ' tomorrow evening zebra '
    || (select string_agg(md5(i::text), ' ') from generate_series(1, 28) i))),
  'josies-vancouver', 'an over-long query is cut to 100 characters, so it still finds the list');
select is((select count(*)::int from public.search_shared_lists('apricot marmalade')), 1, 'a prefix still finds it');
select is((select count(*)::int from public.search_shared_lists('marmalade')), 1, 'so does a word start');
select is((select count(*)::int from public.search_shared_lists(repeat('q', 500))), 0, 'a long query with no match finds nothing');
reset role;

-- ---------------------------------------------------------------- closing dropped places
select has_column('public', 'places', 'last_seen_release', 'places.last_seen_release exists');
select has_function('public', 'mark_missing_places_closed',
  array['text', 'date', 'double precision', 'double precision', 'double precision', 'double precision'],
  'mark_missing_places_closed exists');
select ok(has_function_privilege('service_role',
  'public.mark_missing_places_closed(text, date, double precision, double precision, double precision, double precision)', 'execute'),
  'service_role can run it');
select ok(not has_function_privilege('authenticated',
  'public.mark_missing_places_closed(text, date, double precision, double precision, double precision, double precision)', 'execute'),
  'authenticated cannot');
select ok(not has_function_privilege('anon',
  'public.mark_missing_places_closed(text, date, double precision, double precision, double precision, double precision)', 'execute'),
  'anon cannot');

-- an overture place outside the box (Toronto) and the seeded custom places stay as they are
insert into public.places (source, source_id, name, city, country, location)
values ('overture', 'launch-hygiene-toronto', 'Toronto Test Diner', 'Toronto', 'CA',
  extensions.st_point(-79.38, 43.65)::extensions.geography);

-- all but two open seeded overture places were seen in the new release
create temp table t_unseen as
  select id from public.places
  where source = 'overture' and closed_at is null and source_id <> 'launch-hygiene-toronto'
  order by id limit 2;
update public.places set last_seen_release = '2026-12-01.0'
where source = 'overture' and closed_at is null and source_id <> 'launch-hygiene-toronto'
  and id not in (select id from t_unseen);
update public.places set last_seen_release = '2026-12-01.0' where source = 'overture' and closed_at is not null;

-- the dry run the import's mass-close guard uses
select ok(has_function_privilege('service_role',
  'public.count_missing_places(text, double precision, double precision, double precision, double precision)', 'execute'),
  'service_role can run count_missing_places');
select ok(not has_function_privilege('authenticated',
  'public.count_missing_places(text, double precision, double precision, double precision, double precision)', 'execute')
  and not has_function_privilege('anon',
  'public.count_missing_places(text, double precision, double precision, double precision, double precision)', 'execute'),
  'authenticated and anon cannot');
select is((select (open_total, would_close)::text from public.count_missing_places('2026-12-01.0', -123.5, 48.9, -122.4, 49.6)),
  (select (count(*)::int, 2)::text from public.places
   where source = 'overture' and closed_at is null and location::extensions.geometry && extensions.st_makeenvelope(-123.5, 48.9, -122.4, 49.6, 4326)),
  'it counts the open overture places in the box and the 2 that would close, changing nothing');
select is((select count(*)::int from public.places where closed_at = date '2026-12-01'), 0, 'and closes nothing');

-- bad arguments
select throws_ok($$select public.mark_missing_places_closed(null, '2026-12-01', -123.5, 48.9, -122.4, 49.6)$$,
  'P0001', 'invalid_argument', 'a null argument is refused');
select throws_ok($$select public.mark_missing_places_closed('r', '2026-12-01', -122.4, 48.9, -123.5, 49.6)$$,
  'P0001', 'invalid_argument', 'xmin above xmax is refused');
select throws_ok($$select public.mark_missing_places_closed('r', '2026-12-01', -123.5, 49.6, -122.4, 48.9)$$,
  'P0001', 'invalid_argument', 'ymin above ymax is refused');
select throws_ok($$select * from public.count_missing_places('r', -123.5, null, -122.4, 49.6)$$,
  'P0001', 'invalid_argument', 'count_missing_places refuses a null argument');
select throws_ok($$select * from public.count_missing_places('r', -122.4, 48.9, -123.5, 49.6)$$,
  'P0001', 'invalid_argument', 'and a reversed box');

select is(public.mark_missing_places_closed('2026-12-01.0', '2026-12-01', -123.5, 48.9, -122.4, 49.6), 2,
  'it closes exactly the two unseen places in the box and returns 2');
select is((select count(*)::int from public.places where id in (select id from t_unseen) and closed_at = date '2026-12-01'),
  2, 'both carry the release date');
select is(public.mark_missing_places_closed('2026-12-01.0', '2026-12-01', -123.5, 48.9, -122.4, 49.6), 0,
  'running it again returns 0');
select is((select closed_at from public.places where source_id = 'launch-hygiene-toronto'), null,
  'a place outside the box is untouched');
select is((select count(*)::int from public.places where source = 'custom' and closed_at is not null), 0,
  'custom places are untouched');

-- a closed place is no longer found by search (existing behaviour)
select is((select count(*)::int from public.search_places(
  (select name from public.places where id = (select id from t_unseen limit 1)), 49.28, -123.12, 50)
  where (place).id in (select id from t_unseen)), 0, 'search_places no longer finds a closed place');

select ok((select pg_get_triggerdef(oid) from pg_trigger where tgname = 'shared_lists_set_search_key') like '%UPDATE OF title%',
  'the search key trigger fires only when the title is written');

select * from finish();
rollback;
