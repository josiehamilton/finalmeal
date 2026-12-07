begin;
create extension if not exists pgtap with schema extensions;

select plan(115);

-- Reading shared lists: get_shared_list, get_shared_list_picks, search_shared_lists, save_list and
-- the list slug on Activity. Runs on the dev seed (Josie ...0001 public with lists josies-vancouver
-- 8 picks at 6 places, josies-sushi, josies-ramen, josies-old-list (off); Mike ...0002; Ari ...0003;
-- Sam ...0006 (new); Priya ...0007 private with priyas-vancouver). Fresh account ...00f1 is new.
-- Everything rolls back with the transaction.

create function public.test_login(p_uid uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

create function public.test_anon()
returns void
language sql
as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true);
$$;

create function public.test_pick(p_username text, p_dish text)
returns uuid
language sql
security definer
as $$
  select k.id from public.picks k
  join public.profiles u on u.id = k.user_id
  join public.dishes d on d.id = k.dish_id
  where u.username = p_username and d.name = p_dish;
$$;

create function public.test_acts(p_actor uuid, p_type public.activity_type)
returns integer
language sql
security definer
as $$
  select count(*)::integer from public.activities where actor_id = p_actor and type = p_type;
$$;

create function public.test_notes(p_uid uuid, p_type public.activity_type)
returns integer
language sql
security definer
as $$
  select count(*)::integer from public.notifications n
  join public.activities a on a.id = n.activity_id
  where n.user_id = p_uid and a.type = p_type;
$$;

-- ---------------------------------------------------------------- shape and grants
select has_function('public', 'get_shared_list', array['text'], 'get_shared_list exists');
select has_function('public', 'get_shared_list_picks', array['text'], 'get_shared_list_picks exists');
select has_function('public', 'search_shared_lists', array['text', 'integer'], 'search_shared_lists exists');
select has_function('public', 'save_list', array['text'], 'save_list exists');
select ok(has_function_privilege('anon', 'public.get_shared_list(text)', 'execute'), 'anon can read a list');
select ok(has_function_privilege('anon', 'public.get_shared_list_picks(text)', 'execute'), 'anon can read its picks');
select ok(not has_function_privilege('anon', 'public.search_shared_lists(text, integer)', 'execute'), 'anon cannot search');
select ok(not has_function_privilege('anon', 'public.save_list(text)', 'execute'), 'anon cannot save a list');
select ok(not has_function_privilege('authenticated', 'public._visible_list(uuid, text)', 'execute'), 'authenticated cannot run _visible_list');
select ok(not has_function_privilege('anon', 'public._visible_list(uuid, text)', 'execute'), 'anon cannot run _visible_list');
select ok(has_function_privilege('authenticated', 'public.get_my_notifications(timestamptz, integer)', 'execute'), 'authenticated runs get_my_notifications');
select ok(not has_function_privilege('anon', 'public.get_my_notifications(timestamptz, integer)', 'execute'), 'anon cannot run get_my_notifications');

-- Skewers is a custom spot Josie made, with geocoding bookkeeping the masked read must hide.
update public.places set created_by = '00000000-0000-4000-8000-000000000001',
  geocode_status = 'pending', geocode_attempts = 2, geocoder = 'test'
where name = 'Skewers' and source = 'custom';
select is((select count(*)::int from public.places where name = 'Skewers' and source = 'custom' and created_by is not null
    and geocode_status is not null and geocode_attempts is not null and geocoder is not null), 1,
  'setup: Skewers carries created_by and geocoding fields');

-- ---------------------------------------------------------------- anon reads a public list
set local role anon;
select public.test_anon();
select is((select title from public.get_shared_list('josies-vancouver')), 'Josie’s Vancouver', 'anon: the title');
select is((select note from public.get_shared_list('josies-vancouver')), 'Kin Kao first. Trust me.', 'anon: the note');
select is((select owner_username from public.get_shared_list('josies-vancouver')), 'josiehamilton', 'anon: the owner');
select is((select array[pick_count, place_count, final_count, honorable_count]
    from public.get_shared_list('josies-vancouver')), array[8, 6, 1, 7], 'anon: 8 / 6 / 1 / 7');
select is((select filter from public.get_shared_list('josies-vancouver')), null::jsonb, 'anon: no filter');
select is((select viewer_follow_state from public.get_shared_list('josies-vancouver')), null::text, 'anon: no follow state');
select is((select viewer_is_owner from public.get_shared_list('josies-vancouver')), false, 'anon is not the owner');
select is((select owner_is_private from public.get_shared_list('josies-vancouver')), false, 'a public owner');
select is((select slug from public.get_shared_list('JOSIES-VANCOUVER')), 'josies-vancouver', 'the slug is case-insensitive');
select throws_ok($$select * from public.get_shared_list('no-such-list')$$, 'P0001', 'list_not_found', 'a missing list');
select throws_ok($$select * from public.get_shared_list(repeat('a', 500))$$, 'P0001', 'list_not_found', 'a 500-character slug');
select throws_ok($$select * from public.get_shared_list('')$$, 'P0001', 'list_not_found', 'a blank slug');
select throws_ok($$select * from public.get_shared_list('josies-old-list')$$, 'P0001', 'list_not_found', 'anon: a turned-off list');
select throws_ok($$select * from public.get_shared_list_picks('josies-old-list')$$, 'P0001', 'list_not_found', 'anon: a turned-off list has no picks');

select is((select count(*)::int from public.get_shared_list_picks('josies-vancouver')), 8, 'anon: 8 rows');
select is((select dish_name from public.get_shared_list_picks('josies-vancouver') limit 1), 'Pork Gyro', 'the first is Pork Gyro');
select is((select tier::text || slot from public.get_shared_list_picks('josies-vancouver') limit 1), 'final1', 'a Final at slot 1');
select is((select place ->> 'name' from public.get_shared_list_picks('josies-vancouver') limit 1), 'Skewers', 'at Skewers');
select is((select array_agg(dish_name order by n) from (
    select dish_name, row_number() over () as n from public.get_shared_list_picks('josies-vancouver')) t where n in (2, 3)),
  array['Tonkotsu Ramen', 'Pork Gyoza'], 'then the Marutama picks together');
select is((select count(distinct place ->> 'name')::int from public.get_shared_list_picks('josies-vancouver')), 6, 'six places');
select is((select count(*)::int from (
    select place ->> 'name' as p, lag(place ->> 'name') over () as prev, row_number() over () as n
    from public.get_shared_list_picks('josies-vancouver')) t
  where n > 1 and p <> prev), 5, 'rows are grouped by place (5 changes between 6 places)');
select is((select count(*)::int from public.get_shared_list_picks('josies-vancouver') where note is not null), 0, 'no row has a note');
select ok((select tags @> '[{"slug":"greek"}]' and not tags @> '[{"slug":"late-night"}]'
    from public.get_shared_list_picks('josies-vancouver') where dish_name = 'Pork Gyro'),
  'Pork Gyro carries greek but not the personal late-night tag');
select is((select count(*)::int from public.get_shared_list_picks('josies-vancouver') where saved), 0, 'anon: nothing saved');
select ok((select bool_and(can_open) from public.get_shared_list_picks('josies-vancouver')), 'anon: a public owner opens picks');
select ok((select bool_and(place -> 'created_by' = 'null'::jsonb and place -> 'geocode_status' = 'null'::jsonb
      and place -> 'geocode_attempts' = 'null'::jsonb and place -> 'geocoder' = 'null'::jsonb)
    from public.get_shared_list_picks('josies-vancouver') where place ->> 'name' = 'Skewers'),
  'a place made by its owner is masked (created_by and geocoding fields null)');

-- a private owner's list opens for anyone with the link, but its rows do not open
select is((select owner_username from public.get_shared_list('priyas-vancouver')), 'priyashah', 'anon: Priya''s list opens');
select is((select owner_is_private from public.get_shared_list('priyas-vancouver')), true, 'and names a private owner');
select is((select pick_count from public.get_shared_list('priyas-vancouver')), 2, 'with 2 picks');
select is((select count(*)::int from public.get_shared_list_picks('priyas-vancouver') where not can_open), 2, 'anon: neither row opens');
select throws_ok($$select * from public.search_shared_lists('vancouver')$$, '42501', null, 'anon cannot search');
select throws_ok($$select * from public.save_list('josies-vancouver')$$, '42501', null, 'anon cannot save');
reset role;

-- ---------------------------------------------------------------- Mike
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select is((select viewer_follow_state from public.get_shared_list('josies-vancouver')), 'active', 'Mike follows Josie');
select is((select filter from public.get_shared_list('josies-vancouver')), null::jsonb, 'Mike sees no filter');
select is((select viewer_is_owner from public.get_shared_list('josies-vancouver')), false, 'Mike is not the owner');
select is((select count(*)::int from public.get_shared_list_picks('josies-vancouver') where saved), 1, 'Mike has saved one of them');
select is((select dish_name from public.get_shared_list_picks('josies-vancouver') where saved), 'Pork Gyro', 'Pork Gyro');
select is((select count(*)::int from public.get_shared_list_picks('priyas-vancouver') where can_open), 0, 'Mike: Priya''s rows do not open yet');
select throws_ok($$select * from public.get_shared_list('josies-old-list')$$, 'P0001', 'list_not_found', 'Mike: a turned-off list');
select is((select viewer_follow_state from public.get_shared_list('priyas-vancouver')), 'none', 'Mike does not follow Priya');

-- Sam has asked Priya
select public.test_login('00000000-0000-4000-8000-000000000006');
select is((select viewer_follow_state from public.get_shared_list('priyas-vancouver')), 'requested', 'Sam has asked Priya');

-- Priya approves Mike's request
reset role;
insert into public.follows (follower_id, followee_id, status)
values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000007', 'active');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select ok((select bool_and(can_open) from public.get_shared_list_picks('priyas-vancouver')), 'once approved, Mike''s rows open');
select is((select viewer_follow_state from public.get_shared_list('priyas-vancouver')), 'active', 'Mike follows Priya now');

-- ---------------------------------------------------------------- Josie (owner)
select public.test_login('00000000-0000-4000-8000-000000000001');
select is((select is_active from public.get_shared_list('josies-old-list')), false, 'Josie sees her turned-off list');
select is((select count(*) from public.get_shared_list_picks('josies-old-list')), 17::bigint, 'with its picks');
select is((select filter from public.get_shared_list('josies-vancouver')), '{"scope":"custom","cities":["Vancouver|BC|CA"]}'::jsonb, 'the owner sees the filter');
select is((select viewer_is_owner from public.get_shared_list('josies-vancouver')), true, 'the owner');
select is((select viewer_follow_state from public.get_shared_list('josies-vancouver')), null::text, 'no follow state for the owner');
select is((select count(*)::int from public.get_shared_list_picks('josies-vancouver') where can_open), 8, 'the owner opens all');
select is((select count(*)::int from public.get_shared_list_picks('josies-vancouver')
    where tags @> '[{"slug":"late-night"}]'), 0, 'personal tags never show, even for the owner');
select is(public.save_list('josies-vancouver'), 0, 'the owner saves nothing from their own list');

-- ---------------------------------------------------------------- live
select public.remove_pick(public.test_pick('josiehamilton', 'Khao Soi'));
select is((select array[pick_count, place_count] from public.get_shared_list('josies-vancouver')), array[7, 6], 'a removed pick leaves the list');
select is((select count(*)::int from public.get_shared_list_picks('josies-vancouver') where dish_name = 'Khao Soi'), 0, 'and its rows');
select public.demote_pick(public.test_pick('josiehamilton', 'Pork Gyro'));
select is((select final_count from public.get_shared_list('josies-vancouver')), 0, 'a demoted Final leaves the Final count');
select is((select pick_count from public.share_list('{"scope":"final_five"}', 'My Final Five')), 3, 'a final_five list has 3 picks now');
select is((select pick_count from public.get_shared_list('my-final-five')), 3, 'and reads 3');
select is((select pick_count from public.get_shared_list('josies-ramen')), 1, 'the ramen list has 1 pick');
select public.update_pick(public.test_pick('josiehamilton', 'Pork Gyoza'), null,
  (select array_agg(id) from public.tags where slug = 'ramen' and kind = 'food_type'), '{}', null);
select is((select pick_count from public.get_shared_list('josies-ramen')), 2, 'a retagged pick joins the ramen list');
select is((select count(*)::int from public.get_shared_list_picks('josies-ramen') where dish_name = 'Pork Gyoza'), 1, 'with its row');

-- ---------------------------------------------------------------- blocks
reset role;
insert into public.blocks (blocker_id, blocked_id)
values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000003');
select throws_ok($$select * from public.get_shared_list('josies-vancouver')$$, 'P0001', 'list_not_found', 'a blocked viewer: no list');
select throws_ok($$select * from public.get_shared_list_picks('josies-vancouver')$$, 'P0001', 'list_not_found', 'a blocked viewer: no picks');
select throws_ok($$select public.save_list('josies-vancouver')$$, 'P0001', 'list_not_found', 'a blocked viewer cannot save it');
-- Ari has a list; Ari blocks Mike
reset role;
insert into public.shared_lists (owner_id, slug, title, filter)
values ('00000000-0000-4000-8000-000000000003', 'aris-everything', 'Ari''s everything', '{"scope":"everything"}');
insert into public.blocks (blocker_id, blocked_id)
values ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select throws_ok($$select * from public.get_shared_list('aris-everything')$$, 'P0001', 'list_not_found', 'the blocker''s list is gone for the blocked');
select public.test_login('00000000-0000-4000-8000-000000000006');
select lives_ok($$select * from public.get_shared_list('aris-everything')$$, 'but Sam still sees it');
select public.test_login('00000000-0000-4000-8000-000000000003');
select throws_ok($$select * from public.get_shared_list('josies-vancouver')$$, 'P0001', 'list_not_found', 'and the blocker sees nothing of the blocked (either way)');
-- the viewer is the blocker: Josie blocked Ari, Ari owns a list
select public.test_login('00000000-0000-4000-8000-000000000001');
select throws_ok($$select * from public.get_shared_list('aris-everything')$$, 'P0001', 'list_not_found', 'the blocker cannot read the blocked person''s list');
select throws_ok($$select * from public.get_shared_list_picks('aris-everything')$$, 'P0001', 'list_not_found', 'nor its picks');
select throws_ok($$select public.save_list('aris-everything')$$, 'P0001', 'list_not_found', 'nor save it');

-- ---------------------------------------------------------------- search
select public.test_login('00000000-0000-4000-8000-000000000002');
select is((select array_agg(slug order by slug) from public.search_shared_lists('vancouver')),
  array['josies-ramen', 'josies-vancouver'], 'vancouver finds Josie''s two, never Priya''s or the old one');
select is((select slug from public.search_shared_lists('ramen') limit 1), 'josies-ramen', 'ramen starts with Ramen in Vancouver');
select is((select count(*)::int from public.search_shared_lists('   ')), 0, 'a blank query finds nothing');
select is((select count(*)::int from public.search_shared_lists(null)), 0, 'a null query finds nothing');
select is((select slug from public.search_shared_lists('josie’s vancouver') limit 1), 'josies-vancouver', 'typographic apostrophes match, best match first');
select is((select pick_count from public.search_shared_lists('Josie’s Vancouver') limit 1), 7, 'with live counts');
select is((select count(*)::int from public.search_shared_lists('vancouver', 1)), 1, 'the limit applies');
select is((select count(*)::int from public.search_shared_lists('old list')), 0, 'a turned-off list is not found');
select is((select count(*)::int from public.search_shared_lists('Priya')), 0, 'a private owner''s list is never found');

-- a fresh new account: found by itself and by a follower, not by Mike
reset role;
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f1');
insert into public.profiles (id, username, display_name)
values ('00000000-0000-4000-8000-0000000000f1', 'fresh_one', 'Fresh One');
insert into public.picks (user_id, dish_id, tier, original_dish_name)
select '00000000-0000-4000-8000-0000000000f1', d.id, 'honorable', d.name
from public.dishes d where d.name in ('Plain Biryani', 'Cardamom Bun');
insert into public.shared_lists (owner_id, slug, title, filter)
values ('00000000-0000-4000-8000-0000000000f1', 'fresh-picks', 'Zebra noodles', '{"scope":"everything"}');
insert into public.follows (follower_id, followee_id, status)
values ('00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-0000000000f1', 'active');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.search_shared_lists('zebra')), 0, 'Mike does not find a new account''s list');
select public.test_login('00000000-0000-4000-8000-000000000006');
select is((select slug from public.search_shared_lists('zebra')), 'fresh-picks', 'a follower finds it');
select public.test_login('00000000-0000-4000-8000-0000000000f1');
select is((select slug from public.search_shared_lists('zebra noodl')), 'fresh-picks', 'the owner finds it');
select is((select pick_count from public.search_shared_lists('zebra')), 2, 'with its count');

-- a flagged owner: hidden from a follower, found by themselves
reset role;
update public.profiles set trust_level = 'flagged' where id = '00000000-0000-4000-8000-0000000000f1';
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000006');
select is((select count(*)::int from public.search_shared_lists('zebra')), 0, 'a follower does not find a flagged owner''s list');
select public.test_login('00000000-0000-4000-8000-0000000000f1');
select is((select slug from public.search_shared_lists('zebra')), 'fresh-picks', 'a flagged owner still finds their own list');

-- Josie blocks Mike
reset role;
insert into public.blocks (blocker_id, blocked_id)
values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.search_shared_lists('vancouver')), 0, 'Mike finds none of Josie''s lists once blocked');
reset role;
delete from public.blocks where blocker_id = '00000000-0000-4000-8000-000000000001'
  and blocked_id = '00000000-0000-4000-8000-000000000002';
set local role authenticated;

-- ---------------------------------------------------------------- save all
select public.test_login('00000000-0000-4000-8000-000000000002');
select is(public.save_list('josies-vancouver'), 6, 'Mike saves what he had not saved (7 listed, 1 saved)');
select is((select count(*)::int from public.get_my_saves() where via_user_id = '00000000-0000-4000-8000-000000000001'), 7, 'all via Josie');
select is((select count(*)::int from public.get_shared_list_picks('josies-vancouver') where saved), 7, 'every row reads as saved');
select is(public.test_acts('00000000-0000-4000-8000-000000000002', 'saved_from_list'), 2, 'one new saved_from_list activity (the seed has one)');
select is(public.test_acts('00000000-0000-4000-8000-000000000002', 'saved_pick'), 1, 'and no saved_pick activities');
select is(public.save_list('josies-vancouver'), 0, 'again saves nothing');
select is(public.test_acts('00000000-0000-4000-8000-000000000002', 'saved_from_list'), 2, 'and writes no new activity');
set constraints all immediate;
set constraints all deferred;
select is(public.test_notes('00000000-0000-4000-8000-000000000001', 'saved_from_list'), 2, 'Josie has a notification for each (seed and new)');
select throws_ok($$select public.save_list('josies-old-list')$$, 'P0001', 'list_not_found', 'a turned-off list cannot be saved');
select throws_ok($$select public.save_list('nope')$$, 'P0001', 'list_not_found', 'a missing list cannot be saved');
select public.test_login('00000000-0000-4000-8000-000000000003');
select throws_ok($$select public.save_list('josies-vancouver')$$, 'P0001', 'list_not_found', 'Ari (blocked) cannot save Josie''s list');

-- via fields follow spec section 4: null when the pick was not visible to the saver at save time
select public.test_login('00000000-0000-4000-8000-000000000006');
select is(public.save_list('priyas-vancouver'), 2, 'Sam (only requested) saves Priya''s private list');
select is((select count(*)::int from public.saves where user_id = '00000000-0000-4000-8000-000000000006'
  and (via_pick_id is not null or via_user_id is not null)), 0, 'with no via fields, as the picks were not visible');
select is(public.save_list('josies-vancouver'), 6, 'Sam saves Josie''s public list (one already saved)');
select is((select count(*)::int from public.saves where user_id = '00000000-0000-4000-8000-000000000006'
  and via_user_id = '00000000-0000-4000-8000-000000000001' and via_pick_id is not null), 6, 'a public owner''s list keeps both via fields');
select is((select count(*)::int from public.saves where user_id = '00000000-0000-4000-8000-000000000006'), 8, 'eight saves in all');

-- ---------------------------------------------------------------- Activity
select public.test_login('00000000-0000-4000-8000-000000000001');
select is((select list_slug from public.get_my_notifications() where type = 'saved_from_list' order by created_at limit 1),
  'josies-vancouver', 'Activity carries the list slug');
select is((select count(*)::int from public.get_my_notifications() where type <> 'saved_from_list' and list_slug is not null), 0,
  'and only for list rows');

select * from finish();
rollback;
