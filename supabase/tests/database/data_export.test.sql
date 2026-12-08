begin;
create extension if not exists pgtap with schema extensions;

select plan(42);

-- Data export (Phase 7, Task 7). Runs on the dev seed: Josie ...0001 (17 picks, 4 personal tags,
-- 4 shared lists, follows Mike (active) and Priya (requested)), Mike ...0002. Rolls back.

create function public.test_login(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

select has_table('public', 'data_exports', 'data_exports exists');
select ok(not has_table_privilege('authenticated', 'public.data_exports', 'select'), 'authenticated cannot read data_exports');
select ok(not has_table_privilege('authenticated', 'public.data_exports', 'insert'), 'authenticated cannot write data_exports');
select ok(not has_table_privilege('authenticated', 'public.data_exports', 'truncate'), 'authenticated cannot truncate data_exports');
select ok(not has_table_privilege('anon', 'public.data_exports', 'select'), 'anon cannot read data_exports');
select ok(not has_function_privilege('anon', 'public.export_my_data()', 'execute'), 'anon cannot run export_my_data');
select ok(has_function_privilege('authenticated', 'public.export_my_data()', 'execute'), 'authenticated can run export_my_data');

-- Signed out.
set local role authenticated;
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select public.export_my_data() $$, '42501', 'not_authenticated', 'signed out is refused');
reset role;

insert into public.device_attestations (user_id, platform, result, key_id)
values ('00000000-0000-4000-8000-000000000001', 'ios', 'passed', 'export-key-id');

-- As Josie.
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000001');
create temp table ex as select public.export_my_data() as j;
grant select on ex to authenticated;

select is((select j ->> 'format' from ex), 'final-meal-export', 'format');
select is((select j #>> '{devices,-1,key_id}' from ex), 'export-key-id', 'a device check lists its key id');
select is((select (j ->> 'version')::int from ex), 1, 'version is 1');
select is((select jsonb_array_length(j -> 'picks') from ex), 17, '17 picks');
select is((select j #>> '{picks,0,dish}' from ex), 'Pork Gyro', 'the first pick is Pork Gyro');
select is((select j #>> '{picks,0,tier}' from ex), 'final', 'it is a final');
select is((select j #>> '{picks,0,slot}' from ex), '1', 'in slot 1');
select is((select j #>> '{picks,0,place,name}' from ex), 'Skewers', 'at Skewers');
select ok((select j #> '{picks,0,tags}' from ex) @> '[{"kind":"personal","name":"Late night"}]'::jsonb,
  'the gyro carries Josie''s personal tag Late night');
select is((select jsonb_array_length(j -> 'personal_tags') from ex), 4, 'four personal tags');
select ok((select j -> 'following' from ex) @> '[{"username":"mikebrennan","status":"active"}]'::jsonb,
  'following Mike (active)');
select ok((select j -> 'following' from ex) @> '[{"username":"priyashah","status":"requested"}]'::jsonb,
  'following Priya (requested)');
select is((select jsonb_array_length(j -> 'shared_lists') from ex), 4, 'four shared lists');
select ok((select j -> 'shared_lists' from ex) @> '[{"is_active":false}]'::jsonb, 'one of them is inactive');
select isnt((select j #>> '{profile,bio}' from ex), null, 'the bio is set');
select ok(not (select jsonb_path_exists(j, '$.**.trust_level') from ex), 'no trust_level anywhere');
select ok(not (select jsonb_path_exists(j, '$.**.id') from ex), 'no id keys anywhere');
select ok(not (select jsonb_path_exists(j, '$.** ? (@.type() == "string" && @ like_regex "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")') from ex),
  'no uuid-looking string anywhere in the export');
select is((select l -> 'filter' -> 'food_types' from ex, jsonb_array_elements(j -> 'shared_lists') l where l ->> 'slug' = 'josies-sushi'),
  '["Sushi"]'::jsonb, 'the sushi list names its food type');
select ok(not (select l -> 'filter' ? 'food_type_tag_ids' from ex, jsonb_array_elements(j -> 'shared_lists') l where l ->> 'slug' = 'josies-sushi'),
  'and has no food_type_tag_ids key');

-- Mike sees none of Josie's personal tags, even if corrupt data links one to his pick.
reset role;
alter table public.pick_tags disable trigger pick_tags_check_owner;
insert into public.pick_tags (pick_id, tag_id)
select (select id from public.picks where user_id = '00000000-0000-4000-8000-000000000002' limit 1),
       (select id from public.tags where owner_id = '00000000-0000-4000-8000-000000000001' and name = 'Late night');
alter table public.pick_tags enable trigger pick_tags_check_owner;
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select is((select jsonb_path_exists(public.export_my_data(), '$.**.name ? (@ == "Late night")')), false,
  'Mike''s export has none of Josie''s personal tags');
select is((select jsonb_array_length(public.export_my_data() -> 'personal_tags')), 0, 'Mike has no personal tags');
create temp table mx as select public.export_my_data() as j;
grant select on mx to authenticated;
select is((select jsonb_array_length(j -> 'saves') from mx), 1, 'Mike has one save');
select is((select array_agg(k order by k) from mx, jsonb_object_keys(j #> '{saves,0}') k),
  array['dish', 'place', 'saved_at'], 'a save has exactly dish, place and saved_at');
select is((select j #>> '{saves,0,dish}' || ' / ' || (j #>> '{saves,0,place}') from mx), 'Pork Gyro / Skewers',
  'it is the Pork Gyro at Skewers');

-- Limit: Josie's first call is in the table. Josie makes four more (5 total), the sixth fails.
reset role;
select is((select count(*)::int from public.data_exports where user_id = '00000000-0000-4000-8000-000000000001'), 1, 'one export logged for Josie');
set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000001');
select is((select count(*)::int from (select public.export_my_data() from generate_series(1, 4)) q), 4, 'four more exports work (5 in all)');
select throws_ok($$ select public.export_my_data() $$, 'P0001', 'export_limit', 'the 6th in 24 hours raises export_limit');

-- _export_list_filter: helper, not callable by clients.
reset role;
select ok(not has_function_privilege('anon', 'public._export_list_filter(jsonb, uuid)', 'execute'), 'anon cannot run _export_list_filter');
select ok(not has_function_privilege('authenticated', 'public._export_list_filter(jsonb, uuid)', 'execute'), 'authenticated cannot run _export_list_filter');
create temp table flt as
select public._export_list_filter(jsonb_build_object(
  'scope', 'custom', 'cities', jsonb_build_array('Vancouver'), 'tiers', jsonb_build_array('final'),
  'dietary_tag_ids', jsonb_build_array((select id from public.tags where kind = 'dietary' order by name limit 1)),
  'personal_tag_ids', jsonb_build_array(
    (select id from public.tags where owner_id = '00000000-0000-4000-8000-000000000001' and name = 'Late night'),
    gen_random_uuid())
), '00000000-0000-4000-8000-000000000002') as f,
(select name from public.tags where kind = 'dietary' order by name limit 1) as diet;
select is((select f -> 'dietary' from flt), (select jsonb_build_array(diet) from flt), 'dietary ids become names');
select is((select f -> 'personal_tags' from flt), '[]'::jsonb, 'someone else''s personal tag and an unknown id are dropped');
select is((public._export_list_filter(jsonb_build_object('personal_tag_ids', jsonb_build_array(
  (select id from public.tags where owner_id = '00000000-0000-4000-8000-000000000001' and name = 'Late night'))),
  '00000000-0000-4000-8000-000000000001') -> 'personal_tags'), '["Late night"]'::jsonb, 'the owner does get their own personal tag by name');
select is((select f - 'dietary' - 'personal_tags' from flt),
  '{"scope": "custom", "cities": ["Vancouver"], "tiers": ["final"]}'::jsonb, 'scope, cities and tiers are kept');

select * from finish();
rollback;
