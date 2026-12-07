-- Dev-only sample data that mirrors the design canvas. Runs on `supabase db reset`
-- (after the migrations) and never in production. Emails are @example.com.

-- ---------------------------------------------------------------- cities
-- 24 real GeoNames cities (ids, names and populations from cities15000), so a full
-- `pnpm db:import-cities` upserts over them cleanly. City data © GeoNames (CC BY 4.0).
insert into public.cities
  (geoname_id, name, ascii_name, region_code, region_name, country, country_name, population, location)
select
  geoname_id, name, ascii_name, region_code, region_name, country, country_name, population,
  extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography
from (values
  (6173331, 'Vancouver', 'Vancouver', 'BC', 'British Columbia', 'CA', 'Canada', 662248, 49.24966, -123.11934),
  (5814616, 'Vancouver', 'Vancouver', 'WA', 'Washington', 'US', 'United States', 196442, 45.63873, -122.66149),
  (6174041, 'Victoria', 'Victoria', 'BC', 'British Columbia', 'CA', 'Canada', 289625, 48.4359, -123.35155),
  (6167865, 'Toronto', 'Toronto', 'ON', 'Ontario', 'CA', 'Canada', 2794356, 43.70643, -79.39864),
  (6077243, 'Montréal', 'Montreal', 'QC', 'Quebec', 'CA', 'Canada', 1762949, 45.50884, -73.58781),
  (6141256, 'Saskatoon', 'Saskatoon', 'SK', 'Saskatchewan', 'CA', 'Canada', 266141, 52.13238, -106.66892),
  (5128581, 'New York City', 'New York City', 'NY', 'New York', 'US', 'United States', 8804190, 40.71427, -74.00597),
  (4975802, 'Portland', 'Portland', 'ME', 'Maine', 'US', 'United States', 66881, 43.65737, -70.2589),
  (5746545, 'Portland', 'Portland', 'OR', 'Oregon', 'US', 'United States', 652503, 45.52345, -122.67621),
  (5391959, 'San Francisco', 'San Francisco', 'CA', 'California', 'US', 'United States', 827526, 37.77493, -122.41942),
  (5368361, 'Los Angeles', 'Los Angeles', 'CA', 'California', 'US', 'United States', 3820914, 34.05223, -118.24368),
  (4887398, 'Chicago', 'Chicago', 'IL', 'Illinois', 'US', 'United States', 2664452, 41.85003, -87.65005),
  (3530597, 'Mexico City', 'Mexico City', null, 'Mexico City', 'MX', 'Mexico', 12294193, 19.42847, -99.12766),
  (2643743, 'London', 'London', null, 'England', 'GB', 'United Kingdom', 8961989, 51.50853, -0.12574),
  (2988507, 'Paris', 'Paris', null, 'Île-de-France', 'FR', 'France', 2138551, 48.85341, 2.3488),
  (2950159, 'Berlin', 'Berlin', null, 'State of Berlin', 'DE', 'Germany', 3426354, 52.52437, 13.41053),
  (1850147, 'Tokyo', 'Tokyo', null, 'Tokyo', 'JP', 'Japan', 9733276, 35.6895, 139.69171),
  (1853909, 'Osaka', 'Osaka', null, 'Osaka', 'JP', 'Japan', 2753862, 34.69379, 135.50107),
  (1835848, 'Seoul', 'Seoul', null, 'Seoul', 'KR', 'South Korea', 10349312, 37.566, 126.9784),
  (1609350, 'Bangkok', 'Bangkok', null, 'Bangkok', 'TH', 'Thailand', 5104476, 13.75398, 100.50144),
  (1566083, 'Ho Chi Minh City', 'Ho Chi Minh City', null, 'Ho Chi Minh City (HCMC)', 'VN', 'Vietnam', 14002598, 10.82302, 106.62965),
  (1880252, 'Singapore', 'Singapore', null, null, 'SG', 'Singapore', 5638700, 1.28967, 103.85007),
  (2147714, 'Sydney', 'Sydney', 'NSW', 'New South Wales', 'AU', 'Australia', 5638830, -33.86785, 151.20732),
  (2158177, 'Melbourne', 'Melbourne', 'VIC', 'Victoria', 'AU', 'Australia', 5435590, -37.814, 144.96332)
) as v(geoname_id, name, ascii_name, region_code, region_name, country, country_name, population, lat, lng);

-- ---------------------------------------------------------------- people
-- Fixed ids so later phases and tests can refer to people:
-- josie ...0001, mike ...0002, ari ...0003, alli ...0004, dev ...0005, sam ...0006, priya ...0007
-- (Priya is the one private account).
create temp table seed_people (
  id uuid, username text, display_name text, bio text,
  home_geoname_id integer, trust public.trust_level,
  vis public.profile_visibility not null
) on commit drop;
insert into seed_people (id, username, display_name, bio, home_geoname_id, trust, vis) values
  ('00000000-0000-4000-8000-000000000001', 'josiehamilton', 'Josie Hamilton', 'Chasing the perfect meal.', 6173331, 'trusted', 'public'),
  ('00000000-0000-4000-8000-000000000002', 'mikebrennan',   'Mike Brennan',   'Tokyo → NYC. Always hungry.', 5128581, 'trusted', 'public'),
  ('00000000-0000-4000-8000-000000000003', 'arimitchell',   'Ari Mitchell',   'Professional eater. Amateur chef.', 6173331, 'trusted', 'public'),
  ('00000000-0000-4000-8000-000000000004', 'allimercer',    'Alli Mercer',    'Spice level: nuclear.', 6141256, 'trusted', 'public'),
  ('00000000-0000-4000-8000-000000000005', 'devpatel',      'Dev Patel',      null, 6173331, 'trusted', 'public'),
  ('00000000-0000-4000-8000-000000000006', 'samokafor',     'Sam Okafor',     null, 6173331, 'new', 'public'),
  ('00000000-0000-4000-8000-000000000007', 'priyashah',      'Priya Shah',     'Dumplings are a personality.', 6173331, 'trusted', 'private');

insert into auth.users (
  instance_id, id, aud, role, email, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
select
  '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated',
  username || '@example.com', now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
  '', '', '', ''
from seed_people;

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  id::text, id,
  jsonb_build_object('sub', id::text, 'email', username || '@example.com', 'email_verified', true),
  'email', now(), now(), now()
from seed_people;

-- Home city label comes from public.city_label (name, then region_code for US/CA/AU or
-- region_name, then country). Seeded people are already onboarded.
insert into public.profiles (id, username, display_name, bio, home_city_id, home_place_text, home_location, trust_level, visibility, onboarded_at)
select
  sp.id, sp.username, sp.display_name, sp.bio, c.id,
  public.city_label(c),
  c.location,
  sp.trust,
  sp.vis,
  now()
from seed_people sp
join public.cities c on c.geoname_id = sp.home_geoname_id;

-- Trust: Sam is the one new account and stays new (one pick, no bio, no photo, no attestation),
-- though he is old enough. Every trusted person has one passed device check.
update public.profiles set created_at = now() - interval '10 days'
where id = '00000000-0000-4000-8000-000000000006';
insert into public.device_attestations (user_id, platform, result)
select id, 'ios', 'passed' from seed_people where trust = 'trusted';

-- ---------------------------------------------------------------- places
insert into public.places (source, name, area, city, region, country, location)
select
  'custom', name, area, city, region, country,
  extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography
from (values
  ('Skewers',          '4th Ave',      'Vancouver',   'BC',   'CA', 49.2682, -123.1557),
  ('Marutama',         'Bidwell St',   'Vancouver',   'BC',   'CA', 49.2905, -123.1366),
  ('Kin Kao',          'Main St',      'Vancouver',   'BC',   'CA', 49.2620, -123.1010),
  ('Miku',             'Waterfront',   'Vancouver',   'BC',   'CA', 49.2868, -123.1129),
  ('Lotus Noodle Bar', 'Chinatown',    'Vancouver',   'BC',   'CA', 49.2794, -123.1003),
  ('Hearth Bakery',    'Main St',      'Vancouver',   'BC',   'CA', 49.2585, -123.1007),
  ('Sushi Itto',       'Shibuya',      'Tokyo',       'Tokyo','JP', 35.6595,  139.7005),
  ('Sushi Dai',        'Toyosu',       'Tokyo',       'Tokyo','JP', 35.6655,  139.7707),
  ('Spicy Time',       'Downtown',     'Saskatoon',   'SK',   'CA', 52.1332, -106.6700),
  ('Luke’s Lobster',   'Old Port',     'Portland',    'ME',   'US', 43.6563,  -70.2531),
  ('El Callejón',      'Centro',       'Mexico City', 'CDMX', 'MX', 19.4326,  -99.1332),
  ('J. Grill',         'East Village', 'New York',    'NY',   'US', 40.7306,  -73.9866),
  ('Nami',             'SoHo',         'New York',    'NY',   'US', 40.7240,  -73.9970),
  ('Bánh',             'District 1',   'Saigon',      'SG',   'VN', 10.7769,  106.7009)
) as v(name, area, city, region, country, lat, lng);

-- ---------------------------------------------------------------- dishes
-- name_key is filled by a trigger.
insert into public.dishes (place_id, name)
select p.id, v.dish
from (values
  ('Pork Gyro',             'Skewers'),
  ('Wagyu Beef Don',        'Sushi Itto'),
  ('Nigiri Set',            'Sushi Itto'),
  ('Plain Biryani',         'Spicy Time'),
  ('Lobster Roll',          'Luke’s Lobster'),
  ('Tacos Al Pastor',       'El Callejón'),
  ('Smash Burger',          'J. Grill'),
  ('Banh Mi',               'Bánh'),
  ('Khao Soi',              'Kin Kao'),
  ('Crispy Rice Salad',     'Kin Kao'),
  ('Tonkotsu Ramen',        'Marutama'),
  ('Pork Gyoza',            'Marutama'),
  ('Aburi Salmon Oshi',     'Miku'),
  ('Vegan Dan Dan Noodles', 'Lotus Noodle Bar'),
  ('Cardamom Bun',          'Hearth Bakery'),
  ('Omakase',               'Sushi Dai'),
  ('Toro Hand Roll',        'Nami'),
  ('Chicken Karaage',       'Marutama'),
  ('Pad See Ew',            'Kin Kao'),
  ('Butter Chicken',        'Spicy Time'),
  ('Spicy Tuna Roll',       'Nami'),
  ('Xiao Long Bao',         'Lotus Noodle Bar')
) as v(dish, place)
join public.places p on p.name = v.place;

-- ---------------------------------------------------------------- tags
-- The global food_type and dietary tags are reference data: they come from the
-- tag_vocabulary migration, so a fresh `db reset` and production have the same ones.

-- Josie's personal tags
insert into public.tags (kind, name, slug, owner_id)
select 'personal', name, replace(lower(name), ' ', '-'), '00000000-0000-4000-8000-000000000001'
from (values ('Late night'), ('Spicy'), ('Splurge'), ('Rainy day')) as v(name);

-- ---------------------------------------------------------------- picks
-- tier/slot per person; original_dish_name is the dish name. `mins` is how many minutes ago the
-- pick was made: each person's picks get distinct times so lists that sort by newest first are
-- the same after every reset. The other people's times are spread over about three days so the
-- Following feed (people Josie follows) and Nearby (Vancouver-area picks) read like a real week:
-- Ari's swap two minutes ago, Ari's gyro two hours ago, Dev's ramen just under three. Josie's
-- honorables run newest to oldest in the order the ProfileHM board groups them: Marutama (Tonkotsu Ramen, Pork Gyoza), Kin Kao (Khao Soi, Crispy Rice
-- Salad), Miku, Lotus Noodle Bar, Hearth Bakery, then the rest.
insert into public.picks (user_id, dish_id, tier, slot, note, original_dish_name, created_at)
select pe.id, d.id, v.tier::public.pick_tier, v.slot::smallint, v.note, d.name,
       now() - v.mins * interval '1 minute'
from (values
  ('josiehamilton', 'Pork Gyro',             'final',     1,    'Delicious. I’d fly back for it.', 101),
  ('josiehamilton', 'Wagyu Beef Don',        'final',     2,    null, 102),
  ('josiehamilton', 'Plain Biryani',         'final',     3,    null, 103),
  ('josiehamilton', 'Lobster Roll',          'final',     4,    null, 104),
  ('josiehamilton', 'Smash Burger',          'honorable', null, null, 11),
  ('josiehamilton', 'Tacos Al Pastor',       'honorable', null, null, 12),
  ('josiehamilton', 'Banh Mi',               'honorable', null, null, 13),
  ('josiehamilton', 'Tonkotsu Ramen',        'honorable', null, null, 1),
  ('josiehamilton', 'Khao Soi',              'honorable', null, null, 3),
  ('josiehamilton', 'Aburi Salmon Oshi',     'honorable', null, null, 5),
  ('josiehamilton', 'Vegan Dan Dan Noodles', 'honorable', null, null, 6),
  ('josiehamilton', 'Cardamom Bun',          'honorable', null, null, 7),
  ('josiehamilton', 'Omakase',               'honorable', null, null, 8),
  ('josiehamilton', 'Nigiri Set',            'honorable', null, null, 9),
  ('josiehamilton', 'Toro Hand Roll',        'honorable', null, null, 10),
  ('josiehamilton', 'Pork Gyoza',            'honorable', null, null, 2),
  ('josiehamilton', 'Crispy Rice Salad',     'honorable', null, null, 4),
  ('mikebrennan',   'Smash Burger',          'final',     1,    null, 4300),
  ('mikebrennan',   'Wagyu Beef Don',        'final',     2,    'God tier. I still dream about it.', 300),
  ('mikebrennan',   'Spicy Tuna Roll',       'honorable', null, null, 2900),
  ('arimitchell',   'Pork Gyro',             'final',     1,    'Delicious. I’d fly back for it.', 120),
  ('arimitchell',   'Smash Burger',          'final',     2,    null, 2),
  ('arimitchell',   'Tacos Al Pastor',       'honorable', null, null, 5000),
  ('arimitchell',   'Chicken Karaage',       'honorable', null, 'Crunchiest in the city.', 180),
  ('allimercer',    'Plain Biryani',         'final',     1,    'The spice level was absolutely perfect.', 1000),
  ('allimercer',    'Khao Soi',              'final',     2,    null, 1100),
  ('allimercer',    'Tacos Al Pastor',       'final',     3,    null, 1200),
  ('allimercer',    'Butter Chicken',        'honorable', null, 'Order it hot. Then hotter.', 1500),
  ('devpatel',      'Tonkotsu Ramen',        'final',     1,    'The broth is a religious experience.', 170),
  ('devpatel',      'Pad See Ew',            'final',     2,    null, 600),
  ('devpatel',      'Khao Soi',              'honorable', null, 'Not quite top five, but I’d cross town for it.', 2000),
  ('samokafor',     'Omakase',               'honorable', null, null, 900),
  ('priyashah',     'Xiao Long Bao',         'final',     1,    'Worth the burnt tongue.', 240),
  ('priyashah',     'Cardamom Bun',          'honorable', null, null, 4000)
) as v(username, dish, tier, slot, note, mins)
join seed_people pe on pe.username = v.username
join public.dishes d on d.name = v.dish;

-- Josie's pick tags (global tags by kind+slug, personal tags by owner+slug)
insert into public.pick_tags (pick_id, tag_id)
select p.id, t.id
from (values
  ('Pork Gyro',             'greek'),
  ('Pork Gyro',             'late-night'),
  ('Wagyu Beef Don',        'rice-bowl'),
  ('Wagyu Beef Don',        'gluten-free'),
  ('Plain Biryani',         'indian'),
  ('Plain Biryani',         'vegan'),
  ('Plain Biryani',         'gluten-free'),
  ('Lobster Roll',          'seafood'),
  ('Tacos Al Pastor',       'tacos'),
  ('Tacos Al Pastor',       'gluten-free'),
  ('Smash Burger',          'burgers'),
  ('Banh Mi',               'sandwiches'),
  ('Khao Soi',              'thai'),
  ('Khao Soi',              'noodles'),
  ('Khao Soi',              'dairy-free'),
  ('Tonkotsu Ramen',        'ramen'),
  ('Tonkotsu Ramen',        'noodles'),
  ('Aburi Salmon Oshi',     'sushi'),
  ('Aburi Salmon Oshi',     'low-fodmap'),
  ('Vegan Dan Dan Noodles', 'noodles'),
  ('Vegan Dan Dan Noodles', 'vegan'),
  ('Vegan Dan Dan Noodles', 'spicy'),
  ('Cardamom Bun',          'bakery'),
  ('Cardamom Bun',          'gluten-free'),
  ('Omakase',               'sushi'),
  ('Omakase',               'gluten-free'),
  ('Omakase',               'splurge'),
  ('Nigiri Set',            'sushi'),
  ('Nigiri Set',            'low-fodmap'),
  ('Toro Hand Roll',        'sushi'),
  ('Pork Gyoza',            'dumplings'),
  ('Pork Gyoza',            'pork'),
  ('Crispy Rice Salad',     'thai'),
  ('Crispy Rice Salad',     'spicy'),
  ('Crispy Rice Salad',     'gluten-free')
) as v(dish, tag_slug)
join public.dishes d on d.name = v.dish
join public.picks p on p.dish_id = d.id and p.user_id = '00000000-0000-4000-8000-000000000001'
join public.tags t on t.slug = v.tag_slug
  and (t.owner_id is null or t.owner_id = '00000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------- follows
insert into public.follows (follower_id, followee_id, status)
select f.id, e.id, 'active'
from (values
  ('josiehamilton', 'mikebrennan'), ('josiehamilton', 'arimitchell'), ('josiehamilton', 'devpatel'),
  ('mikebrennan', 'josiehamilton'), ('arimitchell', 'josiehamilton'), ('allimercer', 'josiehamilton'),
  ('devpatel', 'josiehamilton'),    ('samokafor', 'josiehamilton')
) as v(follower, followee)
join seed_people f on f.username = v.follower
join seed_people e on e.username = v.followee;

-- Priya is private: Josie and Sam have asked and are waiting for her to approve.
insert into public.follows (follower_id, followee_id, status)
select f.id, e.id, 'requested'
from (values ('josiehamilton', 'priyashah'), ('samokafor', 'priyashah')) as v(follower, followee)
join seed_people f on f.username = v.follower
join seed_people e on e.username = v.followee;

-- ---------------------------------------------------------------- shared lists
-- Every filter is already in normal form (the shared_lists_filter_normal check enforces it).
-- created_at is fixed so get_my_lists reads Vancouver, sushi, ramen, old list for Josie.
insert into public.shared_lists (owner_id, slug, title, note, filter, created_at) values
  ('00000000-0000-4000-8000-000000000001', 'josies-vancouver', 'Josie’s Vancouver', 'Kin Kao first. Trust me.',
   '{"scope":"custom","cities":["Vancouver|BC|CA"]}'::jsonb, now() - interval '1 day');

insert into public.shared_lists (owner_id, slug, title, filter, created_at)
select
  '00000000-0000-4000-8000-000000000001', 'josies-sushi', 'Sushi, around the world',
  jsonb_build_object(
    'scope', 'custom',
    'food_type_tag_ids', jsonb_build_array((select id from public.tags where kind = 'food_type' and slug = 'sushi'))
  ),
  now() - interval '2 days';

insert into public.shared_lists (owner_id, slug, title, filter, created_at)
select
  '00000000-0000-4000-8000-000000000001', 'josies-ramen', 'Ramen in Vancouver',
  jsonb_build_object(
    'scope', 'custom',
    'cities', jsonb_build_array('Vancouver|BC|CA'),
    'food_type_tag_ids', jsonb_build_array((select id from public.tags where kind = 'food_type' and slug = 'ramen'))
  ),
  now() - interval '3 days';

insert into public.shared_lists (owner_id, slug, title, filter, created_at) values
  ('00000000-0000-4000-8000-000000000007', 'priyas-vancouver', 'Priya’s Vancouver',
   '{"scope":"custom","cities":["Vancouver|BC|CA"]}'::jsonb, now() - interval '1 day');

insert into public.shared_lists (owner_id, slug, title, filter, is_active, created_at) values
  ('00000000-0000-4000-8000-000000000001', 'josies-old-list', 'Josie’s old list',
   '{"scope":"everything"}'::jsonb, false, now() - interval '4 days');

-- ---------------------------------------------------------------- saves
-- Josie saves four dishes through other people's picks (minutes ago: 30, 60, 90, 120); Mike's
-- save came through Josie's Pork Gyro. Each save has its saved_pick activity below.
insert into public.saves (user_id, dish_id, via_pick_id, via_user_id, created_at)
select u.id, k.dish_id, k.id, k.user_id, now() - v.mins * interval '1 minute'
from (values
  ('josiehamilton', 'arimitchell', 'Chicken Karaage',  30),
  ('josiehamilton', 'devpatel',    'Pad See Ew',       60),
  ('josiehamilton', 'allimercer',  'Butter Chicken',   90),
  ('josiehamilton', 'mikebrennan', 'Spicy Tuna Roll', 120),
  ('mikebrennan',   'josiehamilton', 'Pork Gyro',      60)
) as v(saver, owner, dish, mins)
join seed_people u on u.username = v.saver
join seed_people o on o.username = v.owner
join public.dishes d on d.name = v.dish
join public.picks k on k.dish_id = d.id and k.user_id = o.id;

-- ---------------------------------------------------------------- activities and notifications
-- Every created_at is set explicitly. One added_* per pick at the pick's time (Ari's Tacos Al
-- Pastor is added_final: it was a Final Meal until the Smash Burger dethroned it).
insert into public.activities (actor_id, type, pick_id, created_at)
select k.user_id,
  case when k.tier = 'final' or (k.user_id = '00000000-0000-4000-8000-000000000003' and d.name = 'Tacos Al Pastor')
       then 'added_final' else 'added_honorable' end::public.activity_type,
  k.id, k.created_at
from public.picks k
join public.dishes d on d.id = k.dish_id;

-- Ari's swap: same pick and same time as Ari's Smash Burger added_final, so the feed shows it once.
insert into public.activities (actor_id, type, pick_id, other_pick_id, created_at)
select '00000000-0000-4000-8000-000000000003', 'dethroned', n.id, o.id, n.created_at
from (select p.id, p.created_at from public.picks p join public.dishes d on d.id = p.dish_id
       where p.user_id = '00000000-0000-4000-8000-000000000003' and d.name = 'Smash Burger') n,
     (select p.id from public.picks p join public.dishes d on d.id = p.dish_id
       where p.user_id = '00000000-0000-4000-8000-000000000003' and d.name = 'Tacos Al Pastor') o;

insert into public.activities (actor_id, type, target_user_id, created_at) values
  ('00000000-0000-4000-8000-000000000004', 'followed', '00000000-0000-4000-8000-000000000001',
   now() - interval '14 minutes'),
  ('00000000-0000-4000-8000-000000000001', 'follow_requested', '00000000-0000-4000-8000-000000000007',
   now() - interval '30 minutes'),
  ('00000000-0000-4000-8000-000000000006', 'follow_requested', '00000000-0000-4000-8000-000000000007',
   now() - interval '50 minutes');

-- Saved picks: Mike saved Josie's Pork Gyro; Josie's four saves, at the times of the saves.
insert into public.activities (actor_id, type, pick_id, created_at)
select s.user_id, 'saved_pick', s.via_pick_id, s.created_at
from public.saves s
where s.via_pick_id is not null;

insert into public.activities (actor_id, type, list_id, created_at)
select '00000000-0000-4000-8000-000000000002', 'saved_from_list', id, now() - interval '2880 minutes'
from public.shared_lists where slug = 'josies-vancouver';

-- Notifications are not inserted here: the activities above fan out to them by themselves (the
-- activities_fan_out trigger is deferred to commit), so run it now. Josie gets four: Ari's swap
-- (she follows Ari), Alli's follow, and Mike's save of her gyro and of her list. The seed adds
-- no push tokens, so nothing is queued in push_outbox.
set constraints all immediate;

-- Everything older than 30 minutes is read, so Josie's Activity opens with two unread (Ari's
-- dethroning and Alli's follow), as on the board.
update public.notifications set read_at = now() where created_at < now() - interval '30 minutes';
