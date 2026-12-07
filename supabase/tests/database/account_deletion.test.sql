begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

-- Account deletion (Phase 7, Task 6). Runs on the dev seed: Josie ...0001 (4 shared lists: josies-vancouver,
-- josies-sushi, josies-ramen, josies-old-list), Mike ...0002 (saved Josie's Pork Gyro). Rolls back.

create function public.test_login(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

-- Reports: Josie filed one (about Mike), and Mike filed one about Josie's profile.
insert into public.reports (reporter_id, target_type, target_id, reason)
values ('00000000-0000-4000-8000-000000000001', 'profile', '00000000-0000-4000-8000-000000000002', 'spam'),
       ('00000000-0000-4000-8000-000000000002', 'profile', '00000000-0000-4000-8000-000000000001', 'other');

-- A data export row, so the uuid scan below really covers data_exports.
insert into public.data_exports (user_id) values ('00000000-0000-4000-8000-000000000001');

select has_table('public', 'retired_list_slugs', 'retired_list_slugs exists');
select ok(not has_table_privilege('authenticated', 'public.retired_list_slugs', 'select'), 'authenticated cannot read retired slugs');
select ok(not has_table_privilege('anon', 'public.retired_list_slugs', 'select'), 'anon cannot read retired slugs');
select ok(not has_table_privilege('authenticated', 'public.retired_list_slugs', 'insert'), 'authenticated cannot write retired slugs');

delete from auth.users where id = '00000000-0000-4000-8000-000000000001';

-- Nothing in public holds Josie's id any more: every uuid column of every base table is scanned, so
-- a person-id column with no foreign key (which a cascade would never clean) is caught too. The one
-- exception is reports.target_id: reports about them are kept as is (ids and reasons only).
do $$
declare
  r record;
  v_n integer;
  v_bad text := '';
  v_seen integer := 0;
begin
  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.data_type = 'uuid'
      and not (c.table_name = 'reports' and c.column_name = 'target_id')
  loop
    v_seen := v_seen + 1;
    execute format('select count(*) from public.%I where %I = %L', r.table_name, r.column_name,
      '00000000-0000-4000-8000-000000000001')
      into v_n;
    if v_n > 0 then v_bad := v_bad || r.table_name || '.' || r.column_name || ' '; end if;
  end loop;
  perform set_config('t.leftovers', v_bad, true);
  perform set_config('t.scanned', v_seen::text, true);
end $$;
select cmp_ok(current_setting('t.scanned')::int, '>=', 50, 'the scan visited at least 50 uuid columns');
select is(current_setting('t.leftovers'), '', 'no uuid column in public holds Josie''s id (except reports.target_id)');
select is((select count(*)::int from public.profiles where id = '00000000-0000-4000-8000-000000000001'), 0, 'the profile is gone');
select is((select count(*)::int from public.picks where user_id = '00000000-0000-4000-8000-000000000001'), 0, 'her picks are gone');
select is((select count(*)::int from public.shared_lists where owner_id = '00000000-0000-4000-8000-000000000001'), 0, 'her lists are gone');

select results_eq(
  $$select slug::text from public.retired_list_slugs
    where slug in ('josies-vancouver', 'josies-sushi', 'josies-ramen', 'josies-old-list') order by 1$$,
  $$values ('josies-old-list'), ('josies-ramen'), ('josies-sushi'), ('josies-vancouver')$$,
  'her four slugs are retired');

set local role authenticated;
select public.test_login('00000000-0000-4000-8000-000000000002');
select is(
  (select slug from public.share_list('{"scope":"custom","cities":["Vancouver|BC|CA"],"tiers":["honorable","final"]}', 'Josie’s Vancouver')),
  'josies-vancouver-2', 'a retired slug is skipped: Mike gets josies-vancouver-2');
select throws_ok($$select * from public.get_shared_list('josies-vancouver')$$, 'P0001', 'list_not_found',
  'the old link says list_not_found');
reset role;

select is((select count(*)::int from public.saves s join public.dishes d on d.id = s.dish_id
  where s.user_id = '00000000-0000-4000-8000-000000000002' and d.name = 'Pork Gyro'
    and s.via_pick_id is null and s.via_user_id is null), 1,
  'Mike keeps his save of Pork Gyro, without the via');
select is((select count(*)::int from public.dishes where name = 'Pork Gyro'), 1, 'the Pork Gyro dish remains');
select is((select count(*)::int from public.places where name = 'Skewers'), 1, 'the Skewers place remains');
select is((select count(*)::int from public.reports where reporter_id is null and target_id = '00000000-0000-4000-8000-000000000002'), 1,
  'the report Josie filed stays, anonymised');
select is((select count(*)::int from public.reports where target_id = '00000000-0000-4000-8000-000000000001'), 1,
  'the report about Josie stays');

select * from finish();
rollback;
