-- Word filter: no slurs or hate speech in anything other people can read (Apple guideline 1.2).
--
--   1. private.normalize_for_filter(text): the one normal form text is matched in. Lower-case,
--      accents and full-width forms stripped (Unicode NFKD plus a few letters that do not
--      decompose), look-alike characters mapped to letters (@ 4 -> a, 8 -> b, 3 -> e,
--      1 ! | -> i, 0 -> o, 5 $ -> s, 7 + -> t), every other character a space, any run of the
--      same letter collapsed to one letter. Immutable, so it can back a CHECK constraint.
--   2. private.blocked_terms: the list, in normal form (single words, or words joined by one
--      space for a phrase). Terms are collapsed like the text, so a term that collapses onto
--      an ordinary word must not be listed. private.allowed_phrases: real food and place names
--      that contain a listed word; removed from the text before matching. Neither table is
--      readable by any client role. Terms change only through a new migration, and are never
--      printed (not in logs, errors, tests or docs).
--   3. private.has_blocked_term(text): whole words only (never a term inside a longer word),
--      phrases as consecutive words, and spaced-out letters ("s l u r") joined back together.
--   4. private.check_blocked_words(): a before-insert/update trigger that raises exactly
--      'blocked_words' (no detail, no term) on profiles (display_name, username, bio), dishes
--      (name), custom places (name, address; imported places are never checked), picks (note),
--      tags (name) and shared_lists (title, note). On update only a changed column is checked,
--      so an old row that would fail now can still change its other columns. Reports and
--      home_place_text are not checked.

-- ---------------------------------------------------------------- normal form
create function private._normalize_filter(p text, p_symbols boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p is null then null else
    btrim(
      regexp_replace(
        regexp_replace(
          case when p_symbols
            then translate(t.s, '@48310!|$5+7', 'aabeioiisstt')
            else translate(t.s, '4831057', 'abeiost')
          end,
          '[^a-z]+', ' ', 'g'),
        '([a-z])\1+', '\1', 'g'))
  end
  from (
    select replace(replace(replace(replace(
      translate(
        regexp_replace(lower(normalize(p, nfkd)), '[\u0300-\u036f]', '', 'g'),
        'øđłıð', 'odlid'),
      'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'), 'þ', 'th') as s
  ) t;
$$;

-- The stored form: every look-alike (digits and symbols) read as a letter.
create function private.normalize_for_filter(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select private._normalize_filter(p, true);
$$;

-- ---------------------------------------------------------------- tables
create table private.blocked_terms (
  term text primary key,
  check (term = private.normalize_for_filter(term) and term <> '')
);
create table private.allowed_phrases (
  phrase text primary key,
  check (phrase = private.normalize_for_filter(phrase) and phrase <> '')
);
alter table private.blocked_terms enable row level security;
alter table private.allowed_phrases enable row level security;
revoke all on table private.blocked_terms from public, anon, authenticated, service_role;
revoke all on table private.allowed_phrases from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- matcher
-- Matches text that is already normalised.
create function private._has_blocked_text(p_text text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_text text := p_text;
  v_phrase text;
  v_words text[];
  v_cands text[];
  v_run text[] := '{}';
  v_w text;
  v_i int;
  v_j int;
  v_before text;
begin
  if v_text is null or v_text = '' then
    return false;
  end if;

  -- Real food and place names that contain a listed word come out first (whole words only);
  -- ' ## ' keeps the neighbours from joining up. Repeat so adjacent copies all go.
  v_text := ' ' || v_text || ' ';
  for v_phrase in select phrase from private.allowed_phrases loop
    loop
      v_before := v_text;
      v_text := replace(v_text, ' ' || v_phrase || ' ', ' ## ');
      exit when v_text = v_before;
    end loop;
  end loop;
  v_text := btrim(v_text);

  -- Phrases: consecutive whole words (padded with spaces, so a term never matches inside a word).
  if exists (
    select 1 from private.blocked_terms
    where term like '% %' and (' ' || v_text || ' ') like '%' || ' ' || term || ' ' || '%'
  ) then
    return true;
  end if;

  -- Single words, plus every join of 2 or more neighbouring single letters ("s l u r").
  v_words := string_to_array(v_text, ' ');
  v_cands := v_words;
  foreach v_w in array v_words || array['##'] loop
    if char_length(v_w) = 1 then
      v_run := v_run || v_w;
    else
      if coalesce(array_length(v_run, 1), 0) >= 2 then
        for v_i in 1 .. array_length(v_run, 1) - 1 loop
          for v_j in v_i + 1 .. least(array_length(v_run, 1), v_i + 24) loop
            v_cands := v_cands
              || regexp_replace(array_to_string(v_run[v_i:v_j], ''), '([a-z])\1+', '\1', 'g');
          end loop;
        end loop;
      end if;
      v_run := '{}';
    end if;
  end loop;

  return exists (
    select 1 from private.blocked_terms t where t.term = any (v_cands) and t.term not like '% %'
  );
end;
$$;

-- Both readings of look-alike symbols: "z0rbl@x" needs @ as a letter, but "zorblax!!!" needs
-- the ! to stay punctuation. Either reading may block.
create function private.has_blocked_term(p text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private._has_blocked_text(private._normalize_filter(p, true))
      or private._has_blocked_text(private._normalize_filter(p, false));
$$;
revoke all on function private._normalize_filter(text, boolean) from public;
revoke all on function private.normalize_for_filter(text) from public;
revoke all on function private._has_blocked_text(text) from public, anon, authenticated, service_role;
revoke all on function private.has_blocked_term(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- trigger
-- TG_ARGV holds the checked column names. Only a changed column is checked on update.
create function private.check_blocked_words()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_col text;
  v_new jsonb := to_jsonb(new);
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
begin
  foreach v_col in array tg_argv loop
    if (v_old is null or v_new ->> v_col is distinct from v_old ->> v_col)
       and private.has_blocked_term(v_new ->> v_col) then
      raise exception 'blocked_words';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.check_blocked_words() from public, anon, authenticated, service_role;

create trigger profiles_blocked_words before insert or update of display_name, username, bio
  on public.profiles for each row execute function private.check_blocked_words('display_name', 'username', 'bio');
create trigger dishes_blocked_words before insert or update of name
  on public.dishes for each row execute function private.check_blocked_words('name');
create trigger places_blocked_words before insert or update of name, address
  on public.places for each row when (new.source = 'custom')
  execute function private.check_blocked_words('name', 'address');
create trigger picks_blocked_words before insert or update of note
  on public.picks for each row execute function private.check_blocked_words('note');
create trigger tags_blocked_words before insert or update of name
  on public.tags for each row execute function private.check_blocked_words('name');
create trigger shared_lists_blocked_words before insert or update of title, note
  on public.shared_lists for each row execute function private.check_blocked_words('title', 'note');

-- ---------------------------------------------------------------- allow list
-- Real food and place names that contain a listed word.
insert into private.allowed_phrases (phrase)
select distinct private.normalize_for_filter(t) from unnest(array[
  'faggots and peas', 'faggots peas', 'faggots and gravy', 'faggots in gravy',
  'faggots and mash', 'faggots with peas', 'faggots and chips',
  'coon cheese',
  'spic and span', 'spic span'
]) as t;

-- ---------------------------------------------------------------- term list
-- Slurs aimed at people for race, ethnicity, nationality, religion, sexuality, gender identity
-- or disability, and explicit hate phrases. Ordinary profanity is not here, and a word with a
-- common innocent meaning is left out. Every entry goes through normalize_for_filter, so it
-- is stored collapsed and lower-case.
insert into private.blocked_terms (term)
select distinct private.normalize_for_filter(t) from unnest(array[
  -- anti-Black
  'nigga', 'niggas', 'niggah', 'niggaz', 'niggers', 'niglet', 'niglets', 'sandnigger', 'sandniggers',
  'jigaboo', 'jigaboos', 'jiggaboo', 'spearchucker', 'spearchuckers', 'porch monkey',
  'jungle bunny', 'junglebunny', 'darkie', 'darkies', 'darky', 'pickaninny', 'piccaninny',
  'golliwog', 'gollywog', 'wog', 'wogs',
  -- anti-Asian
  'chinky', 'ching chong', 'chinaman', 'chinamen', 'gook', 'gooks', 'zipperhead', 'zipperheads',
  'slant eye', 'slant eyes', 'slanteye',
  -- anti-Latino and anti-immigrant
  'wetback', 'wetbacks', 'spic', 'spics', 'greaseball', 'greaseballs', 'border hopper',
  -- anti-Arab, anti-Muslim and anti-South Asian
  'raghead', 'ragheads', 'towelhead', 'towelheads', 'sand monkey', 'sandmonkey', 'camel jockey',
  'curry muncher', 'muzzie', 'muzzies', 'paki', 'pakis', 'dirty muslim', 'dirty muslims',
  -- anti-Jewish
  'kike', 'kikes', 'kyke', 'yid', 'yids', 'hymie', 'hymies', 'sheeny',
  'christ killer', 'christ killers', 'jew boy', 'jewboy', 'dirty jew', 'dirty jews',
  'filthy jew', 'filthy jews',
  -- anti-Italian, anti-Polish, anti-Indigenous, anti-Traveller and mixed heritage
  'dago', 'dagos', 'wop', 'wops', 'polack', 'polacks', 'injun', 'injuns', 'gyppo', 'gyppos',
  'pikey', 'pikeys', 'half breed', 'halfbreed',
  -- anti-gay and anti-lesbian
  'faggot', 'faggots', 'faggy', 'poofter', 'poofters', 'fudgepacker', 'fudge packer',
  'carpet muncher', 'batty boy', 'sodomite', 'sodomites', 'lesbo', 'lesbos', 'lezzie', 'lezzies',
  'lezzy', 'bulldyke', 'bull dyke',
  -- anti-trans
  'tranny', 'trannies', 'shemale', 'shemales', 'she male',
  -- anti-disability
  'retard', 'retards', 'retarded', 'mongoloid', 'mongoloids', 'window licker',
  -- hate phrases and slogans
  'heil hitler', 'sieg heil', 'white power', 'white genocide', 'gas the jews', 'gas the jew',
  'kill all jews', 'kill all muslims', 'kill all blacks', 'kill all gays', 'death to jews',
  'death to muslims', 'death to gays'
]) as t;
