# Word filter: no slurs or hate speech

**Goal:** stop slurs and hate speech from being posted anywhere other people can read, enforced in the database so no client can get around it, and add a zero-tolerance line to the Terms. This answers Apple's guideline 1.2 (user-generated content needs a way to filter objectionable material) alongside the reporting, blocking, trust levels and `pnpm mod` that already exist.

**Approved by Josie (2026-12-12):** block slurs and hate speech only; ordinary swearing stays allowed (Apple permits it in an app rated for adults); the two pieces of copy below.

**Branch:** `claude/cool-knuth-zsvsi2` from `main`. **Spec:** `docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md` (trust and safety section).

## Global Constraints

- All `CLAUDE.md` rules and the Phase 8 Global Constraints apply: Supabase is codified (a new migration timestamped after every existing one, recorded in `docs/ops/supabase.md` in the same commit; regenerate `database.types.ts` if the schema the clients see changes), the spec changes with the behaviour, test first, commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and the session line.
- **Copy (exact, typographic apostrophes):**
  - Error shown when text is refused: `That includes a word we don’t allow on Final Meal.`
  - Terms, zero-tolerance line: `No hate speech, slurs or harassment. We remove it and may close the account.`
- **Never print the blocked terms** in logs, error messages, chat or reports. Error messages carry only the code. The term list lives in one migration file and nowhere else in the repo (tests use harmless stand-in terms inserted at test time, plus a check that the shipped list loaded).
- **What is blocked:** slurs that target people for race, ethnicity, nationality, religion, sexuality, gender identity or disability, and explicit hate phrases (for example Nazi slogans). **Not blocked:** ordinary profanity (fuck, shit, damn, ass and the like), body words, and words that are slurs only in rare contexts but common in food or everyday use. When in doubt, leave a word out: a false block on an innocent dish name is worse than a gap that reports catch.
- **Existing rows are never re-checked** (only inserts and changes to the checked columns), and imported places (`source` other than `custom`) are never checked, so a places import can't fail on a restaurant name.

## Task 1: The filter in the database

**Files:** a new migration `supabase/migrations/<timestamp>_word_filter.sql`, new pgTAP tests in `supabase/tests/database/`, `docs/ops/supabase.md`, `packages/api/src/database.types.ts` only if regenerating changes it.

1. **Terms table:** `private.blocked_terms (term text primary key, check (term = private.normalize_for_filter(term)))`. No grants to `anon`, `authenticated` or `service_role` beyond what `private` already gives; the list is never readable through the API. Seed it in the same migration with the list described in the Global Constraints. Single words are stored normalised; a phrase is stored as its normalised words joined by one space.
2. **`private.normalize_for_filter(p text) returns text`** (immutable): lower-case; strip accents (use `unaccent` if the extension is available on the local stack and Supabase hosted, otherwise a `translate()` table for Latin accents; say which in the report); map look-alikes `@→a, 4→a, 8→b, 3→e, 1→i, !→i, |→i, 0→o, 5→s, $→s, 7→t, +→t`; collapse any run of the same letter to one letter (`niiice` → `nice`), so terms are stored collapsed too; turn every other non-letter into a single space; trim.
3. **`private.has_blocked_term(p text) returns boolean`** (stable): null or empty is false. Normalise, split into words, and return true when any word equals a single-word term, or any run of consecutive words equals a phrase term. Also catch spaced-out letters: join every run of two or more single-letter words into one word and check that too (`s l u r` → `slur`). Whole words only: a term inside a longer word never matches (the "Scunthorpe" problem).
4. **Triggers:** a `before insert or update of <columns>` trigger per table that raises `exception 'blocked_words'` (no detail, no term) when any listed column's new value has a blocked term (on update, only check a column whose value changed):
   - `profiles`: `display_name`, `username`, `bio`
   - `dishes`: `name`
   - `places`: `name`, plus any free-text address column a person types for a custom spot, only when `new.source = 'custom'`
   - `picks`: `note`
   - `tags`: `name`
   - `shared_lists`: `title`, `note`
   - Not `reports` (people must be able to quote what they report) and not `home_place_text` (a city name).
   Check the write RPCs (`add_pick`, custom place creation, onboarding finish, list create and edit, tag creation) all reach these tables through normal inserts and updates so the triggers fire; report any path that writes these columns another way.
5. **pgTAP tests:** insert harmless stand-in terms at test time (inside the test transaction) and check: exact word blocked on every table and column above; disguises (`@`, digits, accents, repeated letters, mixed case, punctuation between words, spaced-out letters) blocked; a term inside a longer word not blocked; a phrase blocked only as consecutive words; an update that doesn't touch a checked column passes even if an old value would fail; a non-custom place passes; `reports.reason` passes; the error message is exactly `blocked_words`; `anon` and `authenticated` cannot read `private.blocked_terms`. One check that the shipped list is not empty. A list of innocent text that the shipped list must never block: `Scunthorpe`, `class`, `assassin`, `cocktail`, `Dickens`, `Sussex`, `therapist`, `Niger`, `spicy`, `crackers`, `Spotted dick`, `faggots and peas` (a British dish), `Coon cheese` (an Australian cheese, renamed in 2021). Where a slur is also part of a real food or place name, keep the slur in the list and add the innocent phrase to an allow list: `private.allowed_phrases (phrase text primary key)`, stored normalised like the terms; `has_blocked_term` removes every allowed phrase (as whole consecutive words) from the normalised text before matching. Seed it with `faggots and peas`, `faggots peas` and `coon cheese`, and record any others in the report. Add any other food or place word you find the list would hit.
6. `docs/ops/supabase.md`: one entry for the migration (what it adds, that terms are changed only through a new migration, and that the list is never printed).

## Task 2: The message, the Terms and the docs

**Files:** `packages/api/src/errors.ts` and `friendly.ts` (+ tests), one integration test in `packages/api` (e.g. `profile.integration.test.ts` or a new `word-filter.integration.test.ts`), the Terms text in `apps/web` (`legal.ts` or wherever the Terms copy lives, + its test if one checks the text), the app's About/legal copy only if it duplicates the Terms, spec, `docs/known-gaps.md`, `docs/store/listing-draft.md`, `docs/needs-from-josie.md`.

1. New `FriendlyCode` `'blocked_words'` mapped from the database message `blocked_words`, with the copy above. Unit tests for the mapping and the copy.
2. Integration test against the local stack: with a stand-in term inserted by the test (service role), updating a profile bio, adding a pick with a note, and creating a shared list with a title each fail with `blocked_words`; then the stand-in is removed.
3. Check every screen that writes these fields shows `friendlyMessage(e)` next to the field (onboarding name and handle, Edit profile, Add/Edit pick note and tags, custom dish and spot names, Share a list title and note, web `/join` name and handle). List each in the report; fix any that swallow the error or show a generic message, with a test.
4. Terms: add the zero-tolerance line (exact copy) in the section about what people may post.
5. Spec (trust and safety): the filter, what it covers, where, and that ordinary swearing is allowed.
6. `docs/known-gaps.md`: replace the "Apple guideline 1.2" line under App Store submission with what remains (nothing, or a note that the list grows from reports). `docs/store/listing-draft.md`: the guideline 1.2 row now names the filter. `docs/needs-from-josie.md`: record the decision and both pieces of copy under Phase 8 decisions as Done.

Markdown is edited by hand, never run through Prettier.

## Done means

Both tasks reviewed, one whole-branch review with its fixes, CI green, then Josie decides on the merge.
