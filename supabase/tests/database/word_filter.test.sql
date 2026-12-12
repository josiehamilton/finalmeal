begin;
create extension if not exists pgtap with schema extensions;

select plan(122);

-- Word filter: slurs and hate speech are refused by triggers on every column other people can
-- read. The tests use harmless stand-in terms inserted inside this transaction ("zorblax",
-- "quibble", and the phrase "gloop fnarg"); the shipped list is only checked for being loaded
-- and for never blocking innocent text. Runs on the dev seed (Josie ...0001, Mike ...0002,
-- Priya ...0007 is private). Rolls back.

insert into private.blocked_terms (term) values
  (private.normalize_for_filter('zorblax')),
  (private.normalize_for_filter('quibble')),
  (private.normalize_for_filter('gloop fnarg')),
  (private.normalize_for_filter('slur'));
insert into private.allowed_phrases (phrase) values (private.normalize_for_filter('zorblax pie'));

-- ---------------------------------------------------------------- normalisation
select is(private.normalize_for_filter('  Café,   BAR-ok '), 'cafe bar ok', 'lower-cases, drops punctuation, trims');
select is(private.normalize_for_filter('niiice'), 'niiice', 'keeps a run of the same letter');
select is(private.normalize_for_filter('Crème Brûlée'), 'creme brulee', 'strips accents');
select is(private.normalize_for_filter('Zörblåx'), 'zorblax', 'strips accents inside a word');
select is(private.normalize_for_filter('Z0RBL@X'), 'zorblax', 'maps look-alike characters');
select is(private.normalize_for_filter('$|ur'), 'siur', 'maps $ and | to letters');
select is(private.normalize_for_filter('ＺＯＲＢＬＡＸ'), 'zorblax', 'folds full-width letters');
select is(private.normalize_for_filter(null), null, 'null in, null out');
select is(private.normalize_for_filter('a' || chr(8203) || 'b'), 'ab', 'an invisible character is deleted, not turned into a space');
select is(private.normalize_for_filter('a-b'), 'a b', 'other characters become one space');
select is(private.normalize_for_filter('quibble'), private.normalize_for_filter('QUIBBLE'), 'normal form is stable');

-- ---------------------------------------------------------------- has_blocked_term
select is(private.has_blocked_term(null), false, 'null is not blocked');
select is(private.has_blocked_term(''), false, 'empty is not blocked');
select is(private.has_blocked_term('Zorblax'), true, 'exact word, any case');
select is(private.has_blocked_term('I love a good zorblax.'), true, 'word inside a sentence');
select is(private.has_blocked_term('Z0rbl@x'), true, 'digits and symbols as letters');
select is(private.has_blocked_term('Zórblàx'), true, 'accents');
select is(private.has_blocked_term('zzzorrrblaaax'), true, 'repeated letters');
select is(private.has_blocked_term('ZoRbLaX'), true, 'mixed case');
select is(private.has_blocked_term('zor-blax'), true, 'a hyphen inside a word joins it');
select is(private.has_blocked_term('great...zorblax!!!'), true, 'punctuation around the word');
select is(private.has_blocked_term('s l u r'), true, 'spaced-out letters');
select is(private.has_blocked_term('s.l.u.r'), true, 'letters split by dots');
select is(private.has_blocked_term('a s l u r b'), true, 'spaced-out letters between other single letters');
select is(private.has_blocked_term('zorblaxes'), false, 'a term inside a longer word is not blocked');
select is(private.has_blocked_term('antizorblax'), false, 'a term at the end of a longer word is not blocked');
select is(private.has_blocked_term('gloop fnarg'), true, 'phrase');
select is(private.has_blocked_term('GLOOP,  fnarg'), true, 'phrase with other spacing');
select is(private.has_blocked_term('gl00p fn@rg'), true, 'phrase with disguises');
select is(private.has_blocked_term('gloop and fnarg'), false, 'a phrase only matches consecutive words');
select is(private.has_blocked_term('fnarg gloop'), false, 'a phrase only matches in order');
select is(private.has_blocked_term('zorblax pie'), false, 'an allowed phrase is removed before matching');
select is(private.has_blocked_term('Zorblax Pie and zorblax'), true, 'a term outside the allowed phrase still blocks');
select is(private.has_blocked_term('a zorblax pie'), false, 'an allowed phrase mid-sentence');
select is(private.has_blocked_term('thezorblax pie'), false, 'an allowed phrase does not leave a glued word behind');

-- invisible characters and look-alike letters from other scripts
select is(private.has_blocked_term('zor' || chr(8203) || 'blax'), true, 'a zero-width space inside a word');
select is(private.has_blocked_term('zor' || chr(173) || 'blax'), true, 'a soft hyphen inside a word');
select is(private.has_blocked_term('zor' || chr(65279) || 'blax'), true, 'a byte-order mark inside a word');
select is(private.has_blocked_term('z' || chr(1086) || 'rblax'), true, 'a Cyrillic o inside a word');
select is(private.has_blocked_term('zorbl' || chr(1072) || 'x'), true, 'a Cyrillic a inside a word');
select is(private.has_blocked_term('z' || chr(959) || 'rblax'), true, 'a Greek omicron inside a word');
select is(private.has_blocked_term('Z' || chr(1054) || 'RBLAX'), true, 'a capital Cyrillic O inside a word');
-- a digit glued on
select is(private.has_blocked_term('zorblax1'), true, 'a digit after a word');
select is(private.has_blocked_term('zorblax420'), true, 'a number after a word');
select is(private.has_blocked_term('88zorblax'), true, 'a number before a word');
select is(private.has_blocked_term('z0rbl4x'), true, 'digit disguises inside a word still block');

-- joining marks inside a word, and more invisible characters
select is(private.has_blocked_term('zor.blax'), true, 'a dot inside a word');
select is(private.has_blocked_term('zor_blax'), true, 'an underscore inside a word');
select is(private.has_blocked_term('z.o.r.b.l.a.x'), true, 'a dot between every letter');
select is(private.has_blocked_term('zor' || chr(39) || 'blax'), true, 'an apostrophe inside a word');
select is(private.has_blocked_term('re' || '.' || 'tard'), true, 'a dot inside a shipped term');
select is(private.has_blocked_term('re' || '_' || 'tard'), true, 'an underscore inside a shipped term');
select is(private.has_blocked_term('fa' || '.' || 'gg' || '_' || 'ot'), true, 'dots and underscores inside another shipped term');
select is(private.has_blocked_term('zor' || chr(4447) || 'blax'), true, 'a Hangul filler inside a word');
select is(private.has_blocked_term('zor' || chr(917569) || 'blax'), true, 'a tag character inside a word');
select is(private.has_blocked_term('zor' || chr(6155) || 'blax'), true, 'a Mongolian variation selector inside a word');
select is(private.has_blocked_term('zor' || chr(7616) || 'blax'), true, 'a combining mark from U+1DC0 inside a word');
select is(private.has_blocked_term('zor' || chr(12644) || 'blax'), true, 'a Hangul filler (U+3164) inside a word');
select is(private.has_blocked_term(chr(609) || 'loop fnarg'), true, 'a Latin script g look-alike');
select is(private.has_blocked_term('zorbl' || chr(593) || 'x'), true, 'a Latin alpha look-alike');
select is(private.has_blocked_term('zor blax'), false, 'a plain space still splits a word');

-- the length cap, and checks that run before the filter
select is(private.has_blocked_term(repeat('a', 2001)), true, 'text over 2,000 characters is refused');
select is(private.has_blocked_term(repeat('good ', 400)), false, 'exactly 2,000 characters of clean text passes');
set local role anon;
select throws_ok($$insert into public.places (source, name, city, country, location) values ('custom', 'Zorblax Cafe', 'Vancouver', 'CA', 'SRID=4326;POINT(-123.1 49.28)')$$, '42501', null, 'anon is stopped by the table checks before the filter runs');
reset role;
select throws_ok($$update public.profiles set bio = repeat('zorblax ', 20) where id = '00000000-0000-4000-8000-000000000001'$$, '23514', null, 'a too-long bio hits its length check first');

-- run-length dominance
select is(private.has_blocked_term('quibble'), true, 'an equal run matches');
select is(private.has_blocked_term('quibbbble'), true, 'a longer run matches');
select is(private.has_blocked_term('qqquuuibbble'), true, 'longer runs everywhere match');
select is(private.has_blocked_term('quible'), false, 'a shorter run does not match');
select is(private.has_blocked_term('quibbl'), false, 'a missing letter does not match');
select is(private.has_blocked_term('very quible'), false, 'a collapsed collision passes in a sentence');
select is(private.has_blocked_term('gloop fnarg'), true, 'a phrase with equal runs matches');
select is(private.has_blocked_term('glop fnarg'), false, 'a phrase word with a shorter run does not match');
select is(private.has_blocked_term('gloooop fnnnarg'), true, 'a phrase with longer runs matches');

-- ---------------------------------------------------------------- the private tables
select is(has_table_privilege('anon', 'private.blocked_terms', 'select'), false, 'anon cannot read the term list');
select is(has_table_privilege('authenticated', 'private.blocked_terms', 'select'), false, 'authenticated cannot read the term list');
select is(has_table_privilege('service_role', 'private.blocked_terms', 'select'), false, 'service_role cannot read the term list');
select is(has_table_privilege('authenticated', 'private.allowed_phrases', 'select'), false, 'authenticated cannot read the allow list');
select is(has_function_privilege('authenticated', 'private.has_blocked_term(text)', 'execute'), false, 'clients cannot call the matcher');
select throws_ok($$insert into private.blocked_terms values ('Not Normal')$$, '23514', null, 'a term must be stored in normal form');
select throws_ok($$insert into private.allowed_phrases values ('Not Normal')$$, '23514', null, 'an allowed phrase must be stored in normal form');

-- ---------------------------------------------------------------- triggers
-- profiles
select throws_ok($$update public.profiles set display_name = 'Zorblax Fan' where id = '00000000-0000-4000-8000-000000000001'$$, 'P0001', 'blocked_words', 'display_name');
select throws_ok($$update public.profiles set username = 'zorblax' where id = '00000000-0000-4000-8000-000000000001'$$, 'P0001', 'blocked_words', 'username');
select throws_ok($$update public.profiles set username = 'z0rbl4x' where id = '00000000-0000-4000-8000-000000000001'$$, 'P0001', 'blocked_words', 'username, disguised');
select throws_ok($$update public.profiles set bio = 'I like zorblax' where id = '00000000-0000-4000-8000-000000000001'$$, 'P0001', 'blocked_words', 'bio');
select lives_ok($$update public.profiles set display_name = 'Josie H', bio = 'Noodles first' where id = '00000000-0000-4000-8000-000000000001'$$, 'a clean profile update passes');
select lives_ok($$update public.profiles set home_place_text = 'Zorblax' where id = '00000000-0000-4000-8000-000000000001'$$, 'home_place_text is not checked');

-- dishes
select throws_ok($$insert into public.dishes (place_id, name) select id, 'Zorblax Soup' from public.places where source = 'custom' limit 1$$, 'P0001', 'blocked_words', 'dishes.name on insert');
select throws_ok($$update public.dishes set name = 'Zorblax' where id = (select id from public.dishes order by id limit 1)$$, 'P0001', 'blocked_words', 'dishes.name on update');
select lives_ok($$insert into public.dishes (place_id, name) select id, 'Zorblax Pie' from public.places where source = 'custom' limit 1$$, 'an allowed phrase passes as a dish name');

-- places (custom only)
select throws_ok($$insert into public.places (source, name, city, country, location) values ('custom', 'Zorblax Cafe', 'Vancouver', 'CA', 'SRID=4326;POINT(-123.1 49.28)')$$, 'P0001', 'blocked_words', 'custom places.name');
select throws_ok($$insert into public.places (source, name, address, city, country, location) values ('custom', 'Fine Cafe', '1 Zorblax St', 'Vancouver', 'CA', 'SRID=4326;POINT(-123.1 49.28)')$$, 'P0001', 'blocked_words', 'custom places.address');
select throws_ok($$update public.places set address = 'Zorblax Lane' where id = (select id from public.places where source = 'custom' order by id limit 1)$$, 'P0001', 'blocked_words', 'custom places.address on update');
select lives_ok($$insert into public.places (source, source_id, name, address, city, country, location) values ('overture', 'wf-test-1', 'Zorblax Grill', '1 Zorblax St', 'Vancouver', 'CA', 'SRID=4326;POINT(-123.1 49.28)')$$, 'an imported place is never checked');
select lives_ok($$insert into public.places (source, name, city, country, location) values ('custom', 'Fine Cafe', 'Vancouver', 'CA', 'SRID=4326;POINT(-123.1 49.28)')$$, 'a clean custom place passes');

-- picks
select throws_ok($$update public.picks set note = 'so zorblax' where id = (select id from public.picks order by id limit 1)$$, 'P0001', 'blocked_words', 'picks.note');
select lives_ok($$update public.picks set note = 'so good' where id = (select id from public.picks order by id limit 1)$$, 'a clean pick note passes');

-- tags
select throws_ok($$insert into public.tags (kind, name, slug, owner_id) values ('personal', 'zorblax', 'zorblax-1', '00000000-0000-4000-8000-000000000001')$$, 'P0001', 'blocked_words', 'tags.name');
select lives_ok($$insert into public.tags (kind, name, slug, owner_id) values ('personal', 'fine', 'fine-1', '00000000-0000-4000-8000-000000000001')$$, 'a clean tag passes');

-- shared lists
select throws_ok($$update public.shared_lists set title = 'Zorblax list' where slug = 'josies-vancouver'$$, 'P0001', 'blocked_words', 'shared_lists.title');
select throws_ok($$update public.shared_lists set note = 'gloop fnarg' where slug = 'josies-vancouver'$$, 'P0001', 'blocked_words', 'shared_lists.note');
select lives_ok($$update public.shared_lists set title = 'A fine list', note = 'nice' where slug = 'josies-vancouver'$$, 'a clean list update passes');

-- An update that leaves a checked column alone passes even if that value would now fail.
alter table public.shared_lists disable trigger user;
update public.shared_lists set title = 'Zorblax old title' where slug = 'josies-vancouver';
alter table public.shared_lists enable trigger user;
select lives_ok($$update public.shared_lists set is_active = false where slug = 'josies-vancouver'$$, 'an update that does not touch a checked column passes');
select lives_ok($$update public.shared_lists set title = 'Zorblax old title' where slug = 'josies-vancouver'$$, 'a column set to its own value passes');

-- reports keep what people quote
select lives_ok($$insert into public.reports (reporter_id, target_type, target_id, reason, details) values ('00000000-0000-4000-8000-000000000002', 'profile', '00000000-0000-4000-8000-000000000001', 'offensive', 'they wrote zorblax')$$, 'reports are never checked');

-- the error carries only the code
select throws_ok($$update public.profiles set bio = 'zorblax' where id = '00000000-0000-4000-8000-000000000001'$$, 'P0001', 'blocked_words', 'the message is exactly blocked_words');

-- ---------------------------------------------------------------- the shipped list
delete from private.blocked_terms where term in (
  private.normalize_for_filter('zorblax'), private.normalize_for_filter('quibble'),
  private.normalize_for_filter('gloop fnarg'), private.normalize_for_filter('slur'));
delete from private.allowed_phrases where phrase = private.normalize_for_filter('zorblax pie');
select cmp_ok((select count(*)::int from private.blocked_terms), '>=', 50, 'the shipped list loaded');
select cmp_ok((select count(*)::int from private.blocked_terms where term like '% %'), '>=', 5, 'the shipped list has phrases');
select is(
  (select array_agg(t) from unnest(array[
    'Scunthorpe', 'class', 'assassin', 'cocktail', 'Dickens', 'Sussex', 'therapist', 'Niger',
    'spicy', 'crackers', 'Spotted dick', 'faggots and peas', 'Coon cheese',
    'Chili con carne', 'Negroni', 'Kaffir lime', 'Pad thai with extra heat', 'Mussels and fries',
    'Hebb Ave', 'a chink in the armour', 'a chink in the armor', 'a chink of light', 'Niger seed'
  ]) t where private.has_blocked_term(t)),
  null, 'innocent text is never blocked by the shipped list'
);
-- Real names and idioms the shipped list must pass (spellings built from parts where they
-- contain a listed word), and the bare term still blocks next to them.
select is(
  (select array_agg(t) from unnest(array[
    'Les' || 'bos ouzo', 'Les' || 'bos olive oil', 'Les' || 'bos style salad', 'Les' || 'bos feta',
    'a ch' || 'ink in my armour', 'a ch' || 'ink in your armor', 'a ch' || 'ink in its armour',
    'a ch' || 'ink in our armor', 'the ch' || 'ink of glasses', 'the ch' || 'ink of ice',
    'cold re' || 'tarded dough', 'cold re' || 'tarded sourdough', 'cold re' || 'tard',
    're' || 'tarded overnight', 're' || 'tarded proof', 're' || 'tarding the dough',
    'H' || 'ymie' || chr(39) || 's Deli'
  ]) t where private.has_blocked_term(t)),
  null, 'the new allow-list phrases pass'
);
select is(private.has_blocked_term('les' || 'bo'), true, 'the singular still blocks');
select is(private.has_blocked_term('re' || 'tard'), true, 'the bare verb-form term still blocks');
select is(private.has_blocked_term('re' || 'tarded'), true, 'the bare adjective-form term still blocks');
select is(private.has_blocked_term('H' || 'ymie'), true, 'the bare nickname term still blocks');
select is(private.has_blocked_term('that ch' || 'ink of light and a ch' || 'ink'), true, 'a bare term blocks next to an allowed phrase');

-- The real spellings block (built from parts, so no term appears in this file).
select is(private.has_blocked_term('n' || 'ig' || 'ger'), true, 'a restored spelling blocks');
select is(private.has_blocked_term('n' || 'ig' || 'ge' || 'rs'), true, 'its plural blocks');
select is(private.has_blocked_term('h' || 'ee' || 'b'), true, 'a restored spelling blocks (2)');
select is(private.has_blocked_term('ch' || 'in' || 'k'), true, 'a restored spelling blocks (3)');
select is(private.has_blocked_term('a ch' || 'in' || 'k and a ch' || 'in' || 'k in the armour'), true, 'a bare use blocks even next to an allowed phrase');
select is(private.has_blocked_term('n' || 'ig' || 'er'), false, 'the one-g spelling is the country');
select ok(exists (select 1 from private.allowed_phrases where phrase = 'faggots and peas'), 'the allow list is seeded');

select * from finish();
rollback;
