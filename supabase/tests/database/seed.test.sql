begin;
create extension if not exists pgtap with schema extensions;

select plan(36);

-- Counts
select is((select count(*)::int from public.profiles), 7, '7 profiles (Priya joined)');
select is((select count(*)::int from public.places where source = 'custom'), 14, '14 canvas places');
select is((select count(*)::int from public.dishes), 22, '22 dishes (five new for the feeds)');
select is((select count(*)::int from public.picks), 34, '34 picks (the other people''s lists are fuller)');

-- Saves match the saved_pick activity
select is(
  (select count(*)::int from public.saves s join public.dishes d on d.id = s.dish_id
    where s.user_id = '00000000-0000-4000-8000-000000000002' and d.name = 'Pork Gyro'),
  1,
  'mike has saved josie''s Pork Gyro dish, matching his saved_pick activity'
);
select is(
  (select s.via_pick_id from public.saves s join public.dishes d on d.id = s.dish_id
    where s.user_id = '00000000-0000-4000-8000-000000000002' and d.name = 'Pork Gyro'),
  (select p.id from public.picks p join public.dishes d on d.id = p.dish_id
    where p.user_id = '00000000-0000-4000-8000-000000000001' and d.name = 'Pork Gyro'),
  'mike''s save came through josie''s Pork Gyro pick'
);
select is(
  (select count(*)::int from public.saves where user_id = '00000000-0000-4000-8000-000000000001'),
  4,
  'josie has 4 saves'
);
select is(
  (select count(*)::int from public.saves s
    join public.activities a on a.actor_id = s.user_id and a.type = 'saved_pick' and a.pick_id = s.via_pick_id
    where s.user_id = '00000000-0000-4000-8000-000000000001'),
  4,
  'each of josie''s saves has its saved_pick activity'
);

-- Josie's picks
select is(
  (select array_agg(slot order by slot) from public.picks
    where user_id = '00000000-0000-4000-8000-000000000001' and tier = 'final'),
  array[1, 2, 3, 4]::smallint[],
  'josie has 4 finals in slots 1-4'
);
select is(
  (select count(*)::int from public.picks
    where user_id = '00000000-0000-4000-8000-000000000001' and tier = 'honorable'),
  13,
  'josie has 13 honorables'
);
select is(
  (select count(distinct d.place_id)::int
    from public.picks p join public.dishes d on d.id = p.dish_id
    where p.user_id = '00000000-0000-4000-8000-000000000001'),
  14,
  'josie''s 17 picks are at 14 distinct places'
);
select is(
  (select d.name from public.picks p join public.dishes d on d.id = p.dish_id
    where p.user_id = '00000000-0000-4000-8000-000000000001' and p.slot = 1),
  'Pork Gyro',
  'josie''s number one is Pork Gyro'
);

-- Newest first is stable: every person's picks have distinct times, and Josie's honorables
-- run in the order the ProfileHM board groups them.
select is(
  (select count(*)::int from (
    select user_id from public.picks group by user_id having count(distinct created_at) <> count(*)
  ) dup),
  0,
  'each person''s picks have distinct created_at times'
);
select is(
  (select array_agg(d.name order by p.created_at desc) from (
    select * from public.picks
    where user_id = '00000000-0000-4000-8000-000000000001' and tier = 'honorable'
    order by created_at desc limit 7) p
    join public.dishes d on d.id = p.dish_id),
  array['Tonkotsu Ramen', 'Pork Gyoza', 'Khao Soi', 'Crispy Rice Salad', 'Aburi Salmon Oshi',
        'Vegan Dan Dan Noodles', 'Cardamom Bun'],
  'josie''s newest honorables are Marutama, Kin Kao, Miku, Lotus Noodle Bar, Hearth Bakery'
);

-- Tags
-- The global vocabulary now comes from the tag_vocabulary migration (see tags.test.sql for
-- its exact contents), not from seed.sql, so the counts are the migration's.
select cmp_ok((select count(*)::int from public.tags where kind = 'food_type' and owner_id is null),
  '>=', 100, 'the migration gives 100 or more global food_type tags');
select is((select count(*)::int from public.tags where kind = 'dietary' and owner_id is null),
  12, '12 global dietary tags (from the migration)');
select is((select count(*)::int from public.tags where kind = 'food_type' and is_featured),
  12, '12 featured food_type tags');
select is((select count(*)::int from public.tags where kind = 'dietary' and is_featured),
  7, '7 featured dietary tags');
select is((select slug from public.tags where name = 'Korean BBQ'), 'korean-bbq',
  'slug is the lower-case name with dashes');
select is(
  (select count(*)::int from public.tags
    where kind = 'personal' and owner_id = '00000000-0000-4000-8000-000000000001'),
  4,
  'josie has 4 personal tags'
);
select is(
  (select count(*)::int from public.pick_tags pt join public.picks p on p.id = pt.pick_id
    where p.user_id = '00000000-0000-4000-8000-000000000001'),
  35,
  'josie''s picks carry 35 tags'
);

-- Social
select is((select count(*)::int from public.follows where status = 'active'), 8, '8 active follows');
select is(
  (select count(*)::int from public.follows
    where status = 'requested' and followee_id = '00000000-0000-4000-8000-000000000007'),
  2,
  'priya has 2 pending follow requests (josie and sam)'
);
select is((select count(*)::int from public.shared_lists), 5, '5 shared lists (4 Josie''s, 1 Priya''s)');
select is(
  (select filter->'cities' from public.shared_lists where slug = 'josies-vancouver'),
  '["Vancouver|BC|CA"]'::jsonb,
  'josies-vancouver filters on the Vancouver city key'
);
select is(
  (select filter->'food_type_tag_ids'->>0 from public.shared_lists where slug = 'josies-sushi'),
  (select id::text from public.tags where kind = 'food_type' and slug = 'sushi'),
  'josies-sushi filters on the Sushi tag id'
);
-- 34 added_* (one per pick) + 1 dethroned + 1 followed + 1 saved_from_list + 5 saved_pick (Mike's
-- and Josie's four) + 2 follow_requested
select is((select count(*)::int from public.activities), 44, '44 activities');
select is(
  (select count(*)::int from public.notifications
    where user_id = '00000000-0000-4000-8000-000000000001'),
  4,
  '4 notifications for josie (the activities fan out to them)'
);
select is(
  (select count(*)::int from public.notifications
    where user_id = '00000000-0000-4000-8000-000000000001' and read_at is null),
  2,
  'two of josie''s notifications are unread (Ari''s dethroning and Alli''s follow)'
);
select is(
  (select count(*)::int from public.notifications
    where user_id = '00000000-0000-4000-8000-000000000007'),
  2,
  '2 notifications for priya (the follow requests)'
);
select is(
  (select other_pick_id is not null from public.activities where type = 'dethroned'),
  true,
  'the dethroned activity names the pick that was displaced'
);

-- People
select is((select trust_level::text from public.profiles where username = 'samokafor'), 'new',
  'sam is a new user');
select is((select count(*)::int from public.profiles where trust_level = 'trusted'), 6,
  'the other six are trusted');
select ok((select created_at <= now() - interval '10 days' + interval '1 hour' from public.profiles where username = 'samokafor'),
  'sam is about 10 days old');
select is((select count(*)::int from public.device_attestations a join public.profiles p on p.id = a.user_id
  where p.trust_level = 'trusted' and a.result = 'passed'), 6, 'each trusted person has a passed attestation');
select is((select visibility::text from public.profiles where username = 'priyashah'), 'private',
  'priya is private');

select * from finish();
rollback;
