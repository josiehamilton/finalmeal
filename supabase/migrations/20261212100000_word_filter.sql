-- Word filter: no slurs or hate speech in anything other people can read (Apple guideline 1.2).
--
--   1. private.normalize_for_filter(text): the one normal form text is matched in. Lower-case;
--      accents and full-width forms stripped (Unicode NFKD plus a few letters that do not
--      decompose); invisible format characters (soft hyphen, zero-width characters, direction
--      marks, variation selectors, byte-order mark) deleted; common Cyrillic and Greek
--      look-alike letters mapped to Latin; look-alike digits and symbols mapped to letters
--      (@ 4 -> a, 8 -> b, 3 -> e, 1 ! | -> i, 0 -> o, 5 $ -> s, 7 + -> t); every other
--      character a space. Runs of the same letter are kept. Immutable, so it can back a CHECK
--      constraint.
--   2. private.blocked_terms: the list, in normal form and real spelling (single words, or words
--      joined by one space for a phrase). A text word matches a term when both have the same
--      letters once runs are collapsed and every run in the text word is at least as long as
--      the term's run ("run-length dominance": a stretched spelling matches, a shorter run
--      does not, so an ordinary word never matches a slur it merely collapses onto). Each row
--      keeps its collapsed form (generated, indexed) so a text word is looked up, not scanned.
--      private.allowed_phrases: real food and place names that contain a listed word, matched
--      the same way and removed from the text before matching. Neither table is readable by
--      any client role. Terms change only through a new migration. The list lives only in this
--      migration; tests use stand-in terms.
--   3. private.has_blocked_term(text): whole words only (never a term inside a longer word),
--      phrases as consecutive words (each word by the same rule), and spaced-out letters
--      ("s l u r") joined back together (up to the longest term's length). The text is read
--      three times: with look-alike digits and symbols as letters ("z0rbl@x"), with them as
--      separators ("word!!!", "word420", "88word"), and with joining marks deleted ("zor.blax").
--      Any reading may block. Text over 2,000 characters is refused outright.
--   4. private.check_blocked_words(): an after-insert/update row trigger that raises exactly
--      'blocked_words' (no detail, no term) on profiles (display_name, username, bio), dishes
--      (name), custom places (name, address; imported places are never checked), picks (note),
--      tags (name) and shared_lists (title, note). On update only a changed column is checked,
--      so an old row that would fail now can still change its other columns. Reports and
--      home_place_text are not checked.

-- ---------------------------------------------------------------- pure helpers
-- No `set search_path` on these: they only call pg_catalog functions, and a function with a
-- `set` clause cannot be inlined.

-- Letters with every run of the same letter cut to one.
create function private._collapse_letters(w text)
returns text
language sql
immutable
as $$
  select regexp_replace(w, '([a-z])\1+', '\1', 'g');
$$;

-- The length of each run of the same letter, in order.
create function private._run_lengths(w text)
returns int[]
language sql
immutable
as $$
  select coalesce(array_agg(char_length(r.m[1]) order by r.i), '{}')
  from regexp_matches(w, '(([a-z])\2*)', 'g') with ordinality as r(m, i);
$$;

-- Run-length dominance: the text word w matches the term t when both have the same letters
-- once runs are collapsed and every run in w is at least as long as t's matching run.
create function private._word_matches(w text, t text)
returns boolean
language sql
immutable
as $$
  select private._collapse_letters(w) = private._collapse_letters(t)
     and not exists (
       select 1 from unnest(private._run_lengths(w), private._run_lengths(t)) as r(a, b)
       where r.a < r.b
     );
$$;

-- ---------------------------------------------------------------- normal form
-- Three readings (p_mode): 1 reads look-alike digits and symbols as letters ("z0rbl@x");
-- 2 reads them as separators ("word!!!", "word420", "88word"); 3 deletes the joining marks
-- - . _ ' * / (and the typographic apostrophe) so the pieces join up ("z.o.r.b.l.a.x"), then
-- reads look-alikes as letters like reading 1. Invisible characters are deleted in all three.
create function private._normalize_filter(p text, p_mode int)
returns text
language sql
immutable
as $$
  select case when p is null then null else
    btrim(
      regexp_replace(
        case p_mode
          when 2 then t.s
          else translate(
            case when p_mode = 3 then regexp_replace(t.s, '[-._''*/’]', '', 'g') else t.s end,
            '@48310!|$5+7', 'aabeioiisstt')
        end,
        '[^a-z]+', ' ', 'g'))
  end
  from (
    select translate(
      replace(replace(replace(replace(
        translate(
          regexp_replace(
            regexp_replace(lower(normalize(p, nfkd)),
              '[\u0300-\u036f\u0483-\u0489\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]',
              '', 'g'),
            '[\u00ad\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff\ufff9-\ufffb\U0001bca0-\U0001bca3\U0001d173-\U0001d17a\U000e0000-\U000e007f\U000e0100-\U000e01ef]',
            '', 'g'),
          'øđłıð', 'odlid'),
        'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'), 'þ', 'th'),
      -- Cyrillic, Greek and Latin-extended letters that look like Latin ones
      'авекмнорстухіјѕαεικνορτυχɡɑɪһԁ',
      'abekmhopctyxijsaeikvoptuxgaihd') as s
  ) t;
$$;

-- The stored form: every look-alike (digits and symbols) read as a letter.
create function private.normalize_for_filter(p text)
returns text
language sql
immutable
as $$
  select private._normalize_filter(p, 1);
$$;

-- ---------------------------------------------------------------- tables
create table private.blocked_terms (
  term text primary key,
  collapsed text generated always as (private._collapse_letters(term)) stored,
  check (term = private.normalize_for_filter(term) and term <> '')
);
create table private.allowed_phrases (
  phrase text primary key,
  collapsed text generated always as (private._collapse_letters(phrase)) stored,
  check (phrase = private.normalize_for_filter(phrase) and phrase <> '')
);
create index blocked_terms_collapsed on private.blocked_terms (collapsed);
create index allowed_phrases_collapsed on private.allowed_phrases (collapsed);
alter table private.blocked_terms enable row level security;
alter table private.allowed_phrases enable row level security;
revoke all on table private.blocked_terms from public, anon, authenticated, service_role;
revoke all on table private.allowed_phrases from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- matcher
-- True when the words from position p_at match the phrase's words one for one.
create function private._phrase_at(p_words text[], p_at int, p_phrase text[])
returns boolean
language plpgsql
immutable
as $$
declare
  v_k int;
begin
  if p_at + array_length(p_phrase, 1) - 1 > coalesce(array_length(p_words, 1), 0) then
    return false;
  end if;
  for v_k in 1 .. array_length(p_phrase, 1) loop
    if not private._word_matches(p_words[p_at + v_k - 1], p_phrase[v_k]) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Matches text that is already normalised. Each word's collapsed form is computed once, then
-- every window of neighbouring words is looked up by its collapsed form in the indexed tables;
-- only the few hits go through the exact run-length check.
create function private._has_blocked_text(p_text text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_words text[];
  v_col text[];
  v_pre int[];
  n int;
  v_max_allow int;
  v_max_term int;
  v_max_len int;
  v_hit record;
  v_pw text[];
  v_j int;
begin
  if p_text is null or p_text = '' then
    return false;
  end if;
  v_words := string_to_array(p_text, ' ');
  n := array_length(v_words, 1);
  select array_agg(private._collapse_letters(w) order by i) into v_col
    from unnest(v_words) with ordinality as u(w, i);

  select coalesce(max(cardinality(string_to_array(phrase, ' '))), 1) into v_max_allow
    from private.allowed_phrases;
  select coalesce(max(cardinality(string_to_array(term, ' '))), 1),
         coalesce(max(char_length(term)) filter (where term not like '% %'), 1)
    into v_max_term, v_max_len
    from private.blocked_terms;

  -- Real food and place names that contain a listed word come out first (whole consecutive
  -- words, same matching rule); '##' keeps the neighbours from joining up.
  for v_hit in
    select a.phrase, w.i
    from (select i, array_to_string(v_col[i:i + m - 1], ' ') as win
          from generate_series(1, n) i, generate_series(1, v_max_allow) m
          where i + m - 1 <= n) w
    join private.allowed_phrases a on a.collapsed = w.win
  loop
    v_pw := string_to_array(v_hit.phrase, ' ');
    if private._phrase_at(v_words, v_hit.i, v_pw) then
      for v_j in v_hit.i .. v_hit.i + array_length(v_pw, 1) - 1 loop
        v_words[v_j] := '##';
        v_col[v_j] := '##';
      end loop;
    end if;
  end loop;

  -- Single words and phrases: consecutive whole words.
  for v_hit in
    select t.term, w.i
    from (select i, array_to_string(v_col[i:i + m - 1], ' ') as win
          from generate_series(1, n) i, generate_series(1, v_max_term) m
          where i + m - 1 <= n) w
    join private.blocked_terms t on t.collapsed = w.win
  loop
    if private._phrase_at(v_words, v_hit.i, string_to_array(v_hit.term, ' ')) then
      return true;
    end if;
  end loop;

  -- Spaced-out letters ("s l u r"): every join of 2 or more neighbouring single-letter words,
  -- up to the longest single-word term.
  v_pre := array_fill(0, array[n + 1]);
  for v_j in 1 .. n loop
    v_pre[v_j + 1] := v_pre[v_j] + case when char_length(v_words[v_j]) = 1 then 1 else 0 end;
  end loop;
  return exists (
    select 1
    from (select array_to_string(v_words[i:j], '') as joined
          from generate_series(1, n - 1) i, generate_series(i + 1, least(n, i + v_max_len - 1)) j
          where v_pre[j + 1] - v_pre[i] = j - i + 1) s
    join private.blocked_terms t on t.collapsed = private._collapse_letters(s.joined)
    where t.term not like '% %' and private._word_matches(s.joined, t.term)
  );
end;
$$;

-- Text over 2,000 characters is refused outright (no filtered column is allowed more than 280).
-- The three readings of look-alike digits, symbols and joining marks: "z0rbl@x" needs @ and 0 as letters, but
-- "zorblax!!!" and "zorblax420" need them to stay separators, and "zor.blax" needs the dot
-- deleted. Any reading may block.
create function private.has_blocked_term(p text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when char_length(p) > 2000 then true else
    private._has_blocked_text(private._normalize_filter(p, 1))
      or private._has_blocked_text(private._normalize_filter(p, 2))
      or private._has_blocked_text(private._normalize_filter(p, 3))
  end;
$$;
revoke all on function private._normalize_filter(text, int) from public;
revoke all on function private._collapse_letters(text) from public;
revoke all on function private._run_lengths(text) from public;
revoke all on function private._word_matches(text, text) from public;
revoke all on function private._phrase_at(text[], int, text[]) from public;
revoke all on function private.normalize_for_filter(text) from public;
revoke all on function private._has_blocked_text(text) from public, anon, authenticated, service_role;
revoke all on function private.has_blocked_term(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- trigger
-- AFTER ROW, so the table's own checks (row-level security, CHECK constraints) run first and
-- a client cannot make the filter scan text the table would have refused. TG_ARGV holds the
-- checked column names. Only a changed column is checked on update.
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

create trigger profiles_blocked_words after insert or update of display_name, username, bio
  on public.profiles for each row execute function private.check_blocked_words('display_name', 'username', 'bio');
create trigger dishes_blocked_words after insert or update of name
  on public.dishes for each row execute function private.check_blocked_words('name');
create trigger places_blocked_words after insert or update of name, address
  on public.places for each row when (new.source = 'custom')
  execute function private.check_blocked_words('name', 'address');
create trigger picks_blocked_words after insert or update of note
  on public.picks for each row execute function private.check_blocked_words('note');
create trigger tags_blocked_words after insert or update of name
  on public.tags for each row execute function private.check_blocked_words('name');
create trigger shared_lists_blocked_words after insert or update of title, note
  on public.shared_lists for each row execute function private.check_blocked_words('title', 'note');

-- ---------------------------------------------------------------- allow list
-- Real food and place names that contain a listed word.
insert into private.allowed_phrases (phrase)
select distinct private.normalize_for_filter(t) from unnest(array[
  'faggots and peas', 'faggots peas', 'faggots and gravy', 'faggots in gravy',
  'faggots and mash', 'faggots with peas', 'faggots and chips',
  'spic and span', 'spic span',
  'chink in the armour', 'chink in the armor', 'chink in his armour', 'chink in his armor',
  'chink in her armour', 'chink in her armor', 'chink in their armour', 'chink in their armor',
  'chinks in the armour', 'chinks in the armor', 'chink of light', 'chinks of light',
  'chink in my armour', 'chink in my armor', 'chink in your armour', 'chink in your armor',
  'chink in its armour', 'chink in its armor', 'chink in our armour', 'chink in our armor',
  -- the sound of glasses, ice and cutlery
  'chink of glasses', 'chink of glass', 'chink of ice', 'chink of cutlery', 'chink of plates',
  'chink of coins',
  -- baking: to retard dough is to slow its proving in the cold
  'retarded dough', 'retarded sourdough', 'retarded bread', 'retarded overnight',
  'retarded proof', 'retard the dough', 'retard the proof',
  'cold retard', 'cold retarded',
  -- a deli name
  'hymie s deli', 'hymie s delicatessen', 'hymies deli', 'hymies delicatessen'
]) as t;

-- ---------------------------------------------------------------- term list
-- Slurs aimed at people for race, ethnicity, nationality, religion, sexuality, gender identity
-- or disability, and explicit hate phrases. Ordinary profanity is not here, and a word with a
-- common innocent meaning is left out. Every entry goes through normalize_for_filter, so it
-- is stored lower-case in its real spelling (runs of the same letter kept).
insert into private.blocked_terms (term)
select distinct private.normalize_for_filter(t) from unnest(array[
  -- anti-Black
  'nigger', 'nigga', 'niggas', 'niggah', 'niggaz', 'niggers', 'niglet', 'niglets', 'sandnigger', 'sandniggers',
  'jigaboo', 'jigaboos', 'jiggaboo', 'spearchucker', 'spearchuckers', 'porch monkey',
  'jungle bunny', 'junglebunny', 'darkie', 'darkies', 'darky', 'pickaninny', 'piccaninny',
  'golliwog', 'gollywog', 'wog', 'wogs',
  -- anti-Asian
  'chink', 'chinks', 'chinky', 'ching chong', 'chinaman', 'chinamen', 'gook', 'gooks', 'zipperhead', 'zipperheads',
  'slant eye', 'slant eyes', 'slanteye',
  -- anti-Latino and anti-immigrant
  'wetback', 'wetbacks', 'spic', 'spics', 'greaseball', 'greaseballs', 'border hopper',
  -- anti-Arab, anti-Muslim and anti-South Asian
  'raghead', 'ragheads', 'towelhead', 'towelheads', 'sand monkey', 'sandmonkey', 'camel jockey',
  'curry muncher', 'muzzie', 'muzzies', 'paki', 'pakis', 'dirty muslim', 'dirty muslims',
  -- anti-Jewish
  'kike', 'kikes', 'kyke', 'yid', 'yids', 'heeb', 'heebs', 'hymie', 'hymies', 'sheeny',
  'christ killer', 'christ killers', 'jew boy', 'jewboy', 'dirty jew', 'dirty jews',
  'filthy jew', 'filthy jews',
  -- anti-Italian, anti-Polish, anti-Indigenous, anti-Traveller and mixed heritage
  'dago', 'dagos', 'wop', 'wops', 'polack', 'polacks', 'injun', 'injuns', 'gyppo', 'gyppos',
  'pikey', 'pikeys', 'half breed', 'halfbreed',
  -- anti-gay and anti-lesbian
  'faggot', 'faggots', 'faggy', 'poofter', 'poofters', 'fudgepacker', 'fudge packer',
  'carpet muncher', 'batty boy', 'sodomite', 'sodomites', 'lesbo', 'lezzie', 'lezzies',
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
