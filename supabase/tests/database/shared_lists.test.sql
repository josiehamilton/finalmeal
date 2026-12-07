begin;
create extension if not exists pgtap with schema extensions;

select plan(150);

-- Shared lists: filter normal form, slugs, writes through functions only, live counts. Runs on
-- the dev seed (Josie 17 picks at 14 places, 4 Final; her lists josies-vancouver, josies-sushi,
-- josies-ramen, josies-old-list; Priya, private, has priyas-vancouver); the seed is untouched
-- and rolled back with the transaction.
-- Users: Josie ...0001, Mike ...0002, Priya ...0007 (private). Fresh users: ...00f1 (profile), ...00f2.

create function public.test_login(p_uid uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

-- ---------------------------------------------------------------- normal form (superuser)
-- Every row of SLUG_CASES and FILTER_CASES in packages/core/src/list-cases.ts, copied by hand
-- (repeat() / generate_series for the long rows). Keep the two in step: a row added there needs
-- the same row here, with the same expected value.
select is(public._list_slug_base($q$Josie’s Vancouver$q$), $q$josies-vancouver$q$, 'slug 0: ' || left($q$Josie’s Vancouver$q$, 30));
select is(public._list_slug_base($q$Sushi, around the world$q$), $q$sushi-around-the-world$q$, 'slug 1: ' || left($q$Sushi, around the world$q$, 30));
select is(public._list_slug_base($q$Crème brûlée$q$), $q$creme-brulee$q$, 'slug 2: ' || left($q$Crème brûlée$q$, 30));
select is(public._list_slug_base($q$🍜$q$), $q$list$q$, 'slug 3: ' || left($q$🍜$q$, 30));
select is(public._list_slug_base($q$ab$q$), $q$list$q$, 'slug 4: ' || left($q$ab$q$, 30));
select is(public._list_slug_base($q$  Late   night!! $q$), $q$late-night$q$, 'slug 5: ' || left($q$  Late   night!! $q$, 30));
select is(public._list_slug_base($q$Mike's NYC$q$), $q$mikes-nyc$q$, 'slug 6: ' || left($q$Mike's NYC$q$, 30));
select is(public._list_slug_base($q$Every noodle bowl and dumpling house I have ever loved in this whole, wide world$q$), $q$every-noodle-bowl-and-dumpling-house-i-have-ever$q$, 'slug 7: ' || left($q$Every noodle bowl and dumpling house I have ever loved in this whole, wide world$q$, 30));
select is(public._list_slug_base($q$----$q$), $q$list$q$, 'slug 8: ' || left($q$----$q$, 30));
select is(public._list_slug_base(repeat('a', 80)), repeat('a', 50), 'slug 9: ' || left(repeat('a', 80), 30));
select is(public._list_slug_base(repeat('a', 45) || ' bcde fghij'), repeat('a', 45) || '-bcde', 'slug 10: ' || left(repeat('a', 45) || ' bcde fghij', 30));
select is(public._list_slug_base(repeat('a', 45) || ' bcdef ghij'), repeat('a', 45), 'slug 11: ' || left(repeat('a', 45) || ' bcdef ghij', 30));
select is(public._list_slug_base($q$Smørrebrød$q$), $q$smorrebrod$q$, 'slug 12: ' || left($q$Smørrebrød$q$, 30));
select is(public._list_slug_base($q$Straße$q$), $q$strasse$q$, 'slug 13: ' || left($q$Straße$q$, 30));
select is(public._list_slug_base($q$Æbleskiver$q$), $q$aebleskiver$q$, 'slug 14: ' || left($q$Æbleskiver$q$, 30));
select is(public._list_slug_base($q$ﬁsh tacos$q$), $q$fish-tacos$q$, 'slug 15: ' || left($q$ﬁsh tacos$q$, 30));
select is(public._list_slug_base($q$ＲＡＭＥＮ$q$), $q$ramen$q$, 'slug 16: ' || left($q$ＲＡＭＥＮ$q$, 30));
select is(public._list_slug_base($q$Top 5 ramen$q$), $q$top-5-ramen$q$, 'slug 17: ' || left($q$Top 5 ramen$q$, 30));
select is(public._list_slug_base($q$東京ラーメン$q$), $q$list$q$, 'slug 18: ' || left($q$東京ラーメン$q$, 30));
select is(public._list_slug_base($q$abc$q$), $q$abc$q$, 'slug 19: ' || left($q$abc$q$, 30));
select is(public._list_slug_base($q$Josie‘s Vancouver$q$), $q$josies-vancouver$q$, 'slug 20: ' || left($q$Josie‘s Vancouver$q$, 30));
select is(public._list_slug_base($q$Josieʼs Vancouver$q$), $q$josies-vancouver$q$, 'slug 21: ' || left($q$Josieʼs Vancouver$q$, 30));
select is(public._list_slug_base($q$Pizza™ Night$q$), $q$pizzatm-night$q$, 'slug 22: ' || left($q$Pizza™ Night$q$, 30));
select is(public._list_slug_base($q$№ 1 Noodle House$q$), $q$no-1-noodle-house$q$, 'slug 23: ' || left($q$№ 1 Noodle House$q$, 30));
select is(public._list_slug_base($q$ØL BAR$q$), $q$ol-bar$q$, 'slug 24: ' || left($q$ØL BAR$q$, 30));
select is(public._list_slug_base($q$STRASSE vs STRAẞE$q$), $q$strasse-vs-strasse$q$, 'slug 25: ' || left($q$STRASSE vs STRAẞE$q$, 30));

select is(public._normalize_list_filter($q${"scope":"everything"}$q$::jsonb), $q${"scope":"everything"}$q$::jsonb, 'filter 0: everything stays');
select is(public._normalize_list_filter($q${"scope":"final_five"}$q$::jsonb), $q${"scope":"final_five"}$q$::jsonb, 'filter 1: final_five stays');
select is(public._normalize_list_filter($q${"scope":"custom","cities":["Vancouver|BC|CA","Vancouver|BC|CA"],"tiers":["honorable","final"]}$q$::jsonb), $q${"scope":"custom","cities":["Vancouver|BC|CA"]}$q$::jsonb, 'filter 2: duplicates and both tiers drop');
select is(public._normalize_list_filter($q${"scope":"custom"}$q$::jsonb), $q${"scope":"everything"}$q$::jsonb, 'filter 3: empty custom becomes everything');
select is(public._normalize_list_filter($q${"scope":"custom","tiers":["honorable"]}$q$::jsonb), $q${"scope":"custom","tiers":["honorable"]}$q$::jsonb, 'filter 4: one tier stays');
select is(public._normalize_list_filter($q${"scope":"custom","food_type_tag_ids":["FFEEDDCC-0000-4000-8000-00000000000B","0A1B2C3D-0000-4000-8000-00000000000A"]}$q$::jsonb), $q${"scope":"custom","food_type_tag_ids":["0a1b2c3d-0000-4000-8000-00000000000a","ffeeddcc-0000-4000-8000-00000000000b"]}$q$::jsonb, 'filter 5: uuids are lower-cased and sorted');
select is(public._normalize_list_filter($q${"scope":"custom","tiers":[],"cities":[]}$q$::jsonb), $q${"scope":"everything"}$q$::jsonb, 'filter 6: empty arrays are dropped');
select is(public._normalize_list_filter($q${"cities":["Vancouver|BC|CA"]}$q$::jsonb), null::jsonb, 'filter 7: missing scope');
select is(public._normalize_list_filter($q${"scope":"all"}$q$::jsonb), null::jsonb, 'filter 8: unknown scope');
select is(public._normalize_list_filter($q${"scope":"custom","extra":1}$q$::jsonb), null::jsonb, 'filter 9: unknown key');
select is(public._normalize_list_filter($q${"scope":"custom","cities":["Vancouver"]}$q$::jsonb), null::jsonb, 'filter 10: city without parts');
select is(public._normalize_list_filter($q${"scope":"custom","cities":[1]}$q$::jsonb), null::jsonb, 'filter 11: number in an array');
select is(public._normalize_list_filter(jsonb_build_object('scope', 'custom', 'cities', (select jsonb_agg('City' || g || '|BC|CA') from generate_series(0, 20) g))), null::jsonb, 'filter 12: 21 entries');
select is(public._normalize_list_filter($q${"scope":"custom","tiers":["gold"]}$q$::jsonb), null::jsonb, 'filter 13: bad tier');
select is(public._normalize_list_filter($q${"scope":"custom","dietary_tag_ids":["nope"]}$q$::jsonb), null::jsonb, 'filter 14: bad uuid');
select is(public._normalize_list_filter($q${"scope":"final_five","tiers":["final"]}$q$::jsonb), null::jsonb, 'filter 15: final_five with a key');
select is(public._normalize_list_filter($q${"scope":"everything","cities":["Vancouver|BC|CA"]}$q$::jsonb), null::jsonb, 'filter 16: everything with a key');
select is(public._normalize_list_filter($q${"scope":"custom","cities":["b|x|y","B|x|y","É|x|y","🍜|x|y","ｚ|x|y"]}$q$::jsonb), $q${"scope":"custom","cities":["B|x|y","b|x|y","É|x|y","ｚ|x|y","🍜|x|y"]}$q$::jsonb, 'filter 17: sorted by code point');
select is(public._normalize_list_filter(jsonb_build_object('scope', 'custom', 'cities', (select jsonb_agg('Vancouver|BC|CA'::text) from generate_series(1, 21) g))), null::jsonb, 'filter 18: duplicates count toward the 20');
select is(public._normalize_list_filter($q${"scope":"custom","dietary_tag_ids":["0a1b2c3d00004000800000000000000a"]}$q$::jsonb), null::jsonb, 'filter 19: uuid without hyphens');
select is(public._normalize_list_filter($q${"scope":"custom","dietary_tag_ids":["{0a1b2c3d-0000-4000-8000-00000000000a}"]}$q$::jsonb), null::jsonb, 'filter 20: uuid in braces');
select is(public._normalize_list_filter($q${"scope":"custom","personal_tag_ids":["0A1B2C3D-0000-4000-8000-00000000000A","0a1b2c3d-0000-4000-8000-00000000000a"]}$q$::jsonb), $q${"scope":"custom","personal_tag_ids":["0a1b2c3d-0000-4000-8000-00000000000a"]}$q$::jsonb, 'filter 21: same uuid in two cases is one entry');
select is(public._normalize_list_filter($q${"scope":"custom","cities":null}$q$::jsonb), null::jsonb, 'filter 22: cities null');
select is(public._normalize_list_filter($q${"scope":"custom","cities":"V|B|C"}$q$::jsonb), null::jsonb, 'filter 23: cities a string');
select is(public._normalize_list_filter($q${"scope":"final_five","tiers":["final","honorable"]}$q$::jsonb), $q${"scope":"final_five"}$q$::jsonb, 'filter 24: final_five with both tiers is final_five');
select is(public._normalize_list_filter($q${"scope":"everything","cities":[]}$q$::jsonb), $q${"scope":"everything"}$q$::jsonb, 'filter 25: everything with empty cities');
select is(public._normalize_list_filter(jsonb_build_object('scope', 'custom', 'cities', jsonb_build_array(repeat('a', 194) || '|BC|CA'))), jsonb_build_object('scope', 'custom', 'cities', jsonb_build_array(repeat('a', 194) || '|BC|CA')), 'filter 26: city key of 200 characters');
select is(public._normalize_list_filter(jsonb_build_object('scope', 'custom', 'cities', jsonb_build_array(repeat('a', 195) || '|BC|CA'))), null::jsonb, 'filter 27: city key of 201 characters');
select is(public._normalize_list_filter(jsonb_build_object('scope', 'custom', 'cities', jsonb_build_array(repeat('🍜', 100) || '||JP'))), jsonb_build_object('scope', 'custom', 'cities', jsonb_build_array(repeat('🍜', 100) || '||JP')), 'filter 28: city key counted in characters, not code units');
select is(public._normalize_list_filter($q${"scope":"custom","cities":["Van\u0001|BC|CA"]}$q$::jsonb), null::jsonb, 'filter 29: control character in a city');
select is(public._normalize_list_filter($q${"scope":"custom","cities":["  |BC|CA"]}$q$::jsonb), null::jsonb, 'filter 30: whitespace-only city name');
select is(public._normalize_list_filter($q${"scope":"custom","cities":["\u00a0|BC|CA"]}$q$::jsonb), $q${"scope":"custom","cities":["\u00a0|BC|CA"]}$q$::jsonb, 'filter 31: no-break-space city name is not blank');
select is(public._normalize_list_filter($q${"scope":"custom","cities":["Van\u0085|BC|CA"]}$q$::jsonb), null::jsonb, 'filter 32: C1 control character in a city');
select is(public._normalize_list_filter($q$[]$q$::jsonb), null::jsonb, 'filter 33: array instead of object');
select is(public._normalize_list_filter($q$null$q$::jsonb), null::jsonb, 'filter 34: null');

-- ---------------------------------------------------------------- structure
select has_function('public', 'share_list', array['jsonb', 'text', 'text'], 'share_list exists');
select has_function('public', 'update_shared_list', array['uuid', 'text', 'text', 'boolean', 'boolean'], 'update_shared_list exists');
select has_function('public', 'get_my_lists', 'get_my_lists exists');
select has_index('public', 'shared_lists', 'shared_lists_owner_created', 'the owner/created index exists');
select ok(not has_function_privilege('anon', 'public.share_list(jsonb, text, text)', 'execute'), 'anon cannot run share_list');
select ok(not has_function_privilege('anon', 'public.update_shared_list(uuid, text, text, boolean, boolean)', 'execute'), 'anon cannot run update_shared_list');
select ok(not has_function_privilege('anon', 'public.get_my_lists()', 'execute'), 'anon cannot run get_my_lists');
select ok(has_function_privilege('authenticated', 'public.share_list(jsonb, text, text)', 'execute'), 'authenticated can run share_list');
select ok(not has_function_privilege('authenticated', 'public._normalize_list_filter(jsonb)', 'execute'), 'nobody can run _normalize_list_filter');
select ok(not has_function_privilege('authenticated', 'public._list_slug_base(text)', 'execute'), 'nobody can run _list_slug_base');
select ok(not has_function_privilege('authenticated', 'public._list_pick_ids(uuid, jsonb)', 'execute'), 'nobody can run _list_pick_ids');
select ok(not has_function_privilege('authenticated', 'public._list_counts(uuid, jsonb)', 'execute'), 'nobody can run _list_counts');
select ok(not has_function_privilege('anon', 'public._list_counts(uuid, jsonb)', 'execute'), 'anon cannot run _list_counts');

-- A direct insert of a filter that is not in normal form violates the check.
select throws_ok($$insert into public.shared_lists (owner_id, slug, title, filter)
  values ('00000000-0000-4000-8000-000000000001', 'not-normal', 'Not normal', '{"scope":"custom"}')$$,
  '23514', 'new row for relation "shared_lists" violates check constraint "shared_lists_filter_normal"',
  'a filter that is not in normal form violates shared_lists_filter_normal');
select ok(not has_function_privilege('anon', 'public._owner_list(uuid)', 'execute'), 'anon cannot run _owner_list');
select ok(not has_function_privilege('authenticated', 'public._owner_list(uuid)', 'execute'), 'authenticated cannot run _owner_list');
select ok(not has_function_privilege('anon', 'public._clean_list_title(text)', 'execute'), 'anon cannot run _clean_list_title');
select ok(not has_function_privilege('authenticated', 'public._clean_list_title(text)', 'execute'), 'authenticated cannot run _clean_list_title');

-- ---------------------------------------------------------------- Josie
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000001');

select is((select count(*)::int from public.shared_lists), 4, 'Josie sees her own 4 lists directly and no one else''s');

-- The same filter again returns the seeded list.
select is(
  (select id from public.share_list('{"scope":"custom","cities":["Vancouver|BC|CA"],"tiers":["honorable","final"]}', 'Josie’s Vancouver')),
  (select id from public.shared_lists where slug = 'josies-vancouver'),
  'sharing the Vancouver filter again returns the seeded list');
select is((select count(*)::int from public.shared_lists), 4, '...and adds no row');
select results_eq(
  $$select pick_count, place_count, final_count from public.share_list('{"scope":"custom","cities":["Vancouver|BC|CA"]}', 'Josie’s Vancouver')$$,
  $$values (8, 6, 1)$$, 'Vancouver is 8 picks, 6 places, 1 Final');

select results_eq(
  $$select slug, pick_count, place_count, final_count from public.share_list('{"scope":"everything"}', 'Josie’s picks')$$,
  $$values ('josies-picks', 17, 14, 4)$$, 'everything: slug josies-picks, 17 / 14 / 4');
select is((select slug from public.share_list('{"scope":"custom","tiers":["honorable"]}', 'Josie’s picks')),
  'josies-picks-2', 'a second title clash gets -2');
select is((select slug from public.share_list('{"scope":"final_five"}', '🍜')), 'list', 'an emoji-only title gives the slug list');
select is((select slug from public.share_list('{"scope":"custom","tiers":["final"]}', '🍜')), 'list-2', '...and the next one list-2');
select is((select title from public.share_list('{"scope":"custom","tiers":["final"]}', E'  Spaced \n  out  ')), 'Spaced out',
  'the title is trimmed and whitespace-collapsed (reused list updated)');
select is((select note from public.share_list('{"scope":"custom","tiers":["final"]}', 'Spaced out', '   ')), null,
  'a blank note is none');
select is((select note from public.share_list('{"scope":"custom","tiers":["final"]}', 'Spaced out', ' hi ')), 'hi',
  'a note is trimmed');

select throws_ok($$select * from public.share_list('{"scope":"everything"}', repeat('x', 81))$$,
  'P0001', 'invalid_list_title', 'an 81-character title is refused');
select throws_ok($$select * from public.share_list('{"scope":"custom","cities":["Nowhere|XX|ZZ"]}', '   ')$$,
  'P0001', 'invalid_list_title', 'a blank title is refused');
select lives_ok($$select * from public.share_list('{"scope":"custom","cities":["Nowhere|XX|ZZ"]}', repeat('é', 80))$$,
  'an 80-character title is fine');
select throws_ok($$select * from public.share_list('{"scope":"custom","cities":["Nowhere|XX|ZZ"]}', 'Long note', repeat('n', 281))$$,
  '23514', null, 'a note over 280 is left to the table check');

select throws_ok($$select * from public.share_list('{"scope":"custom","extra":1}', 'Bad')$$,
  'P0001', 'invalid_list_filter', 'an unknown key is refused');
select throws_ok($$select * from public.share_list((select jsonb_build_object('scope', 'custom', 'dietary_tag_ids', jsonb_build_array(id))
    from public.tags where kind = 'food_type' and slug = 'sushi'), 'Bad')$$,
  'P0001', 'invalid_list_filter', 'a food-type id in dietary_tag_ids is refused');
select throws_ok($$select * from public.share_list((select jsonb_build_object('scope', 'custom', 'food_type_tag_ids', jsonb_build_array(id))
    from public.tags where kind = 'dietary' and slug = 'vegan'), 'Bad')$$,
  'P0001', 'invalid_list_filter', 'a dietary id in food_type_tag_ids is refused');
select is((select pick_count from public.share_list((select jsonb_build_object('scope', 'custom', 'food_type_tag_ids', jsonb_build_array(id))
    from public.tags where kind = 'food_type' and slug = 'sushi'), 'Sushi again')), 4,
  'a real food-type id works (and returns the seeded sushi list)');
select is((select slug from public.share_list((select jsonb_build_object('scope', 'custom', 'food_type_tag_ids', jsonb_build_array(id))
    from public.tags where kind = 'food_type' and slug = 'sushi'), 'Sushi again')), 'josies-sushi',
  '...the same list, not a new one');
select is((select pick_count from public.share_list((select jsonb_build_object('scope', 'custom', 'personal_tag_ids', jsonb_build_array(id))
    from public.tags where kind = 'personal' and slug = 'late-night'), 'Late night')), 1,
  'Josie can share her own personal tag (late-night: 1 pick)');
select throws_ok($$select * from public.share_list(null, 'Bad')$$, 'P0001', 'invalid_list_filter', 'a null filter is refused');
select throws_ok($$select * from public.share_list('{"scope":"custom","personal_tag_ids":["11111111-1111-4111-8111-111111111111"]}', 'Bad')$$,
  'P0001', 'invalid_list_filter', 'a tag id that does not exist is refused');

-- update_shared_list
select results_eq(
  $$select slug, title from public.update_shared_list((select id from public.shared_lists where slug = 'josies-vancouver'), 'Josie in Vancouver')$$,
  $$values ('josies-vancouver', 'Josie in Vancouver')$$, 'a rename leaves the slug alone');
select is((select is_active from public.update_shared_list((select id from public.shared_lists where slug = 'josies-vancouver'), p_is_active => false)),
  false, 'a list can be turned off');
select is((select is_active from public.update_shared_list((select id from public.shared_lists where slug = 'josies-vancouver'), p_is_active => true)),
  true, '...and on again');
select is((select note from public.update_shared_list((select id from public.shared_lists where slug = 'josies-vancouver'), p_clear_note => true)),
  null, 'p_clear_note clears the note');
select is((select note from public.update_shared_list((select id from public.shared_lists where slug = 'josies-vancouver'), p_note => '  Kin Kao first.  ')),
  'Kin Kao first.', 'a note is trimmed on update');
select is((select title from public.update_shared_list((select id from public.shared_lists where slug = 'josies-vancouver'), p_is_active => true)),
  'Josie in Vancouver', 'null arguments leave the title alone');
select throws_ok($$select * from public.update_shared_list((select id from public.shared_lists where slug = 'josies-vancouver'), repeat('x', 81))$$,
  'P0001', 'invalid_list_title', 'update refuses a long title');
select throws_ok($$select * from public.update_shared_list('00000000-0000-4000-8000-0000000000ff')$$,
  'P0001', 'list_not_found', 'a missing id is list_not_found');
select is((select filter from public.update_shared_list((select id from public.shared_lists where slug = 'josies-vancouver'), 'Again')),
  '{"scope":"custom","cities":["Vancouver|BC|CA"]}'::jsonb, 'the filter never changes');

-- Direct writes are closed, even for the owner.
select throws_ok($$update public.shared_lists set title = 'x'$$, '42501', null, 'authenticated cannot update shared_lists');
select throws_ok($$insert into public.shared_lists (owner_id, slug, title) values ('00000000-0000-4000-8000-000000000001', 'direct', 'Direct')$$,
  '42501', null, 'authenticated cannot insert into shared_lists');
select throws_ok($$delete from public.shared_lists$$, '42501', null, 'authenticated cannot delete from shared_lists');

-- get_my_lists
reset role;
-- Clear what this test made so far, to check the seeded order.
delete from public.shared_lists
  where owner_id = '00000000-0000-4000-8000-000000000001'
    and slug not in ('josies-vancouver', 'josies-sushi', 'josies-ramen', 'josies-old-list');
select public.test_login('00000000-0000-4000-8000-000000000001');
-- Age the seeded rows (triggers off, so updated_at is not stamped now) to see them move.
set local session_replication_role = replica;
update public.shared_lists set updated_at = now() - interval '1 day';
update public.picks set updated_at = now() - interval '1 day';
set local session_replication_role = origin;
create temp table lists_before as select slug, updated_at from public.get_my_lists();
create temp table josie_list as select id from public.shared_lists where slug = 'josies-vancouver';
grant select on lists_before, josie_list to authenticated;
set local role authenticated;
select results_eq(
  $$select slug, pick_count, place_count, is_active from public.get_my_lists()$$,
  $$values ('josies-vancouver', 8, 6, true), ('josies-sushi', 4, 4, true), ('josies-ramen', 1, 1, true), ('josies-old-list', 17, 14, false)$$,
  'get_my_lists: Vancouver, sushi, ramen, old list');
select results_eq(
  $$select final_count from public.get_my_lists() where slug = 'josies-old-list'$$, $$values (4)$$,
  'the old list has 4 Final Meals');
select lives_ok($$select public.update_pick(
  (select k.id from public.picks k join public.dishes d on d.id = k.dish_id where d.name = 'Khao Soi' and k.user_id = '00000000-0000-4000-8000-000000000001'),
  'extra', null, null, null)$$, 'Josie edits her Khao Soi pick');
select ok(
  (select l.updated_at > b.updated_at from public.get_my_lists() l join lists_before b using (slug) where slug = 'josies-vancouver'),
  'josies-vancouver updated_at moves forward when a pick in it changes');
select ok(
  (select l.updated_at = b.updated_at from public.get_my_lists() l join lists_before b using (slug) where slug = 'josies-old-list') is false,
  'the everything list moves too');
select ok(
  (select l.updated_at = b.updated_at from public.get_my_lists() l join lists_before b using (slug) where slug = 'josies-sushi'),
  'a list that does not contain that pick keeps its updated_at');

-- No-op writes leave updated_at alone; a blank-ish note is none.
select public.share_list((select jsonb_build_object('scope', 'custom', 'food_type_tag_ids', jsonb_build_array(id))
    from public.tags where kind = 'food_type' and slug = 'sushi'), 'Sushi, around the world');
reset role;
set local session_replication_role = replica;
update public.shared_lists set updated_at = now() - interval '1 day';
set local session_replication_role = origin;
select public.test_login('00000000-0000-4000-8000-000000000001');
create temp table noop_before as select updated_at from public.shared_lists where slug = 'josies-sushi';
grant select on noop_before to authenticated;
set local role authenticated;
select lives_ok($$select * from public.share_list((select jsonb_build_object('scope', 'custom', 'food_type_tag_ids', jsonb_build_array(id))
    from public.tags where kind = 'food_type' and slug = 'sushi'), 'Sushi, around the world')$$, 'sharing the sushi filter again with the same title');
select lives_ok($$select * from public.update_shared_list((select id from public.shared_lists where slug = 'josies-sushi'), 'Sushi, around the world')$$,
  'update_shared_list with no real change');
select ok((select s.updated_at = b.updated_at from public.shared_lists s, noop_before b where s.slug = 'josies-sushi'),
  'no-op writes do not bump the list''s updated_at');
select is((select note from public.update_shared_list((select id from public.shared_lists where slug = 'josies-sushi'), p_note => E' \n\t ')),
  null, 'a note of only whitespace (newline, tab) becomes none');
select is((select note from public.update_shared_list((select id from public.shared_lists where slug = 'josies-sushi'), p_note => E'\n hi there \t')),
  'hi there', 'a note is trimmed of all whitespace');

-- ---------------------------------------------------------------- Mike
select public.test_login('00000000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.shared_lists), 0, 'Mike sees none of Josie''s lists directly');
select is((select count(*)::int from public.get_my_lists()), 0, 'Mike has no lists yet');
select is((select slug from public.share_list('{"scope":"custom","cities":["Vancouver|BC|CA"]}', 'Josie’s Vancouver')),
  'josies-vancouver-2', 'Mike''s clash with Josie''s slug gets -2');
select is((select slug from public.share_list('{"scope":"custom","cities":["Vancouver|BC|CA"]}', 'Whatever')),
  'josies-vancouver-2', 'the same filter again returns Mike''s list (and renames it)');
select throws_ok($$select * from public.update_shared_list((select id from josie_list), 'Mine now')$$,
  'P0001', 'list_not_found', 'Mike cannot update Josie''s list');
select throws_ok($$select * from public.update_shared_list((select id from josie_list), p_is_active => false)$$,
  'P0001', 'list_not_found', 'Mike cannot turn Josie''s list off');
select throws_ok($$select * from public.share_list((select jsonb_build_object('scope', 'custom', 'personal_tag_ids', jsonb_build_array(id))
    from public.tags where kind = 'personal' and slug = 'late-night'), 'Josie night')$$,
  'P0001', 'invalid_list_filter', 'Mike cannot use Josie''s personal tag');
select throws_ok($$select * from public.share_list(jsonb_build_object('scope', 'custom', 'cities',
    (select jsonb_agg('City' || g || '|BC|CA') from generate_series(0, 20) g)), 'Too many')$$,
  'P0001', 'invalid_list_filter', '21 cities are refused');
select throws_ok($$select * from public.share_list('{"scope":"custom","personal_tag_ids":["not-a-uuid"]}', 'Bad id')$$,
  'P0001', 'invalid_list_filter', 'a malformed tag id is refused');
select throws_ok($$select * from public.share_list(jsonb_build_object('scope', 'custom', 'personal_tag_ids',
    (select jsonb_agg(gen_random_uuid()) from generate_series(1, 10000))), 'Ten thousand')$$,
  'P0001', 'invalid_list_filter', '10 000 ids are refused');

-- ---------------------------------------------------------------- Priya (private)
select public.test_login('00000000-0000-4000-8000-000000000007');
select matches((select slug from public.share_list('{"scope":"everything"}', 'Priya’s picks')),
  '^priyas-picks-[0-9a-f]{8}$', 'a private owner''s slug ends in 8 hex characters');
select matches((select slug from public.share_list('{"scope":"final_five"}', 'Priya’s picks')),
  '^priyas-picks-[0-9a-f]{8}$', '...every time');

-- ---------------------------------------------------------------- a fresh user: no profile, the limit
reset role;
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f1'), ('00000000-0000-4000-8000-0000000000f2');
insert into public.profiles (id, username, display_name) values
  ('00000000-0000-4000-8000-0000000000f1', 'fresh_one', 'Fresh One');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-0000000000f2');
select throws_ok($$select * from public.share_list('{"scope":"everything"}', 'No profile')$$,
  'P0001', 'profile_not_found', 'share_list without a profile is profile_not_found');
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$select * from public.share_list('{"scope":"everything"}', 'No user')$$,
  '42501', 'not_authenticated', 'share_list without a user is not_authenticated');
select public.test_login('00000000-0000-4000-8000-0000000000f1');
select lives_ok($$select count(*) from generate_series(1, 30) g,
  lateral public.share_list(jsonb_build_object('scope', 'custom', 'cities', jsonb_build_array('City' || g || '|BC|CA')), 'Limit ' || g)$$,
  '30 new lists in one transaction');
select throws_ok($$select * from public.share_list('{"scope":"custom","cities":["Another|BC|CA"]}', 'One too many')$$,
  'P0001', 'list_limit', 'the 31st raises list_limit');
select lives_ok($$select * from public.share_list('{"scope":"custom","cities":["City1|BC|CA"]}', 'Reused')$$,
  'a reused filter still works at the limit');
select is((select count(*)::int from public.get_my_lists()), 30, 'and made no new list');

-- ---------------------------------------------------------------- anon
reset role;
set local role anon;
select throws_ok($$select * from public.shared_lists$$, '42501', null, 'anon cannot read shared_lists');
select throws_ok($$select * from public.get_my_lists()$$, '42501', null, 'anon cannot run get_my_lists');
select throws_ok($$select * from public.share_list('{"scope":"everything"}', 'Anon')$$, '42501', null, 'anon cannot run share_list');
select throws_ok($$select * from public.update_shared_list('00000000-0000-4000-8000-0000000000ff')$$, '42501', null, 'anon cannot run update_shared_list');
select throws_ok($$select public._list_slug_base('x')$$, '42501', null, 'anon cannot run the helpers');
reset role;
set local role authenticated;
select throws_ok($$select public._normalize_list_filter('{"scope":"everything"}')$$, '42501', null, 'authenticated cannot run the helpers');

-- A retired slug (a deleted list's address, Phase 7) is never handed out again.
reset role;
insert into public.retired_list_slugs (slug) values ('retired-one');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000001');
select is((select slug from public.share_list('{"scope":"custom","cities":["Vancouver|BC|CA"],"tiers":["final"]}', 'Retired one')),
  'retired-one-2', 'a retired slug is skipped');

select * from finish();
rollback;
