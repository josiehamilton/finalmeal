# Phase 7: Trust & safety Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Model rule (Josie):** Sonnet 5.5 subagents implement; Opus 5.5 plans and reviews. Without the plugin, follow `CLAUDE.md` "How we build". **Approved by Josie on 2026-12-07 with every Decision at its default.** Once approved, move it to `docs/superpowers/plans/2026-12-07-phase-7-trust-safety.md` and keep the ledger in `.superpowers/sdd/2026-12-07-phase-7-trust-safety/progress.md`.

**Goal:** Accounts earn trust by the spec's rules, so only trusted people move counts, Nearby and rankings; people can report anything and block anyone; private accounts and blocks are enforced down to the database tables; and anyone can download their data or delete their account for good.

**Architecture:**
- **Private and blocked at the table level.** Phase 4–6 functions already hide private accounts and blocks, but `picks`, `pick_tags` and `profiles` are still directly readable. One helper in a new unexposed schema, `private.can_see(owner)`, wraps `public._can_see(auth.uid(), owner)` so row policies can use it without PostgREST exposing it. `profiles` keeps a public column set (name, handle, photo, visibility); everything else comes through functions (`get_my_profile`, `get_profile`, `get_profile_picks`).
- **Trust is computed in Postgres.** `_evaluate_trust(user)` applies spec §4's rule (age ≥ 3 days, photo or bio, 2 picks at 2 places, attestation passed, not flagged). Triggers re-evaluate a `new` account when it adds a pick, edits its bio or photo, or passes attestation; an hourly `pg_cron` sweep catches accounts that only needed to age. Every change is written to `trust_events`. Counts need no change: `dish_stats`, Discover, Nearby, pick detail and search already count `trusted` only, so promotion and flagging move them at once.
- **Attestation** is an Edge Function, `attest-device`, with a pluggable verifier like the geocoder: `dev` (local stacks only, always passes, spec §8's dev flag), `none` (default elsewhere: records `unsupported`), and the real Apple App Attest / Play Integrity verifiers in Phase 8 (they need the developer accounts and development builds). The app calls it silently after sign-in (spec §5.1).
- **Reports and moderation.** `report_content` files a report (pick, profile, list or place) with a fixed reason. Three different trusted people reporting one account (or its picks or lists) within 30 days flags it automatically (the one Phase 7 "pattern check"). There is no admin dashboard (spec §1.2): a small command-line tool, `pnpm mod`, calls service-only SQL functions to list and resolve reports and flag or unflag people.
- **Blocks** are written only through `block_user` / `unblock_user`, which also remove follows both ways.
- **Your data.** `export_my_data()` returns one JSON document that the app saves as a file through the phone's share sheet (the same locally and in production: no email or storage needed). Account deletion is an Edge Function, `delete-account`, that needs a sign-in code entered in the last 10 minutes, removes the person's files from both storage buckets, then deletes the auth user, which cascades through every table; list addresses are retired so they are never reused.
- **Clients:** `@finalmeal/core` holds the report reasons and copy; `@finalmeal/api` wraps everything; the app gets More options menus with Report and Block, a Report sheet, Blocked accounts, Download my data and Delete account; the web gets `Report this list`.

**Tech Stack:** The Phase 1–6 stack, plus:
- `pg_cron` (bundled with the Supabase Postgres image; enabled by migration, so production gets the same schedule)
- `expo-sharing` (in Expo Go for SDK 58; add with `pnpm --filter @finalmeal/mobile exec expo install expo-sharing`); `expo-file-system` is already installed (use its SDK 58 `File` / `Paths` API)
- Edge Functions use plain `fetch` against PostgREST, Auth admin and Storage, with no network imports (the `push-dispatch` pattern); pure helpers live in `supabase/functions/_shared/` and are tested with `node --test` from `scripts/`

**Spec:** `docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md`: sections 1.1 (Settings: privacy & safety, blocked accounts, download data, delete account, report), 1.2 (advanced fraud detection and an admin dashboard are not in the MVP), 2 (Sign-in: phone only as a step-up; Authenticity), 3 (Edge Functions: attestation, trust jobs), 4 (`profiles.trust_level`, `blocks`, `device_attestations`, `reports`, derived data, trust levels), 5.1 (attestation after sign-in), 5.3 (lists and blocks), 5.4, 5.5 (all of it; "the read rules are enforced in Phase 7"), 8 (dev flag for attestation), 10, 11 (Phase 7 row: "see trusted-only counts behave"), 13. **Canvas:** Privacy (Safety and Your data sections), Settings, OtherProfile (the `More options` button), PickDetail, SharedList, WebDesktop (`Report this list` in the footer), Followers (row style for Blocked accounts), in `design/canvas/project/`, exact copy in `design/canvas-generator/gen.py`. **No board** for: the More options menu, the Report sheet, Blocked accounts, Delete account, Download my data's progress, and the web report dialog (Decision 13). **Carry-forward:** `docs/known-gaps.md` (every Phase 7 item; see "Known gaps: closed or deferred" below), `docs/needs-from-josie.md` row 39, and Phase 6 rulings R10 (deleting an account frees slugs), R11 (flagged owners' lists are not in search), R12 (a flagged owner's list still opens by link) and R22 (a turned-off list is a 404 on the web, even for its owner) in `docs/build-log/phase-6.md`.

## What exists today and what Phase 7 adds

| Area | Already built (Phases 1–6) | Phase 7 adds |
|---|---|---|
| Trust levels | `trust_level` enum and column (`new` default); seed sets it by hand; every count, Nearby, suggestions, Discover, "who picked here" and list search use `trusted` only; flagged accounts are hidden on Discover (even from followers) and in list search (R11) | the rule that promotes `new` → `trusted`, triggers and an hourly sweep, `trust_events`, automatic flagging from reports, manual flag/unflag, flagged accounts left out of people search and made "quiet" (no notifications or pushes to others) |
| Attestation | `device_attestations` table (read own; no writer) | `record_attestation`, the `attest-device` Edge Function and verifiers, the silent call after sign-in |
| Reports | `reports` table, `report_target` / `report_status` enums, an insert-as-yourself policy; nothing in the app or web | fixed reasons, `report_content` with limits, service-only moderation functions, `pnpm mod`, Report in the app (profiles, picks, spots, lists) and `Report this list` on the web |
| Blocks | `blocks` table with direct own-row writes; `_is_blocked`, `_blocked_with`, `_can_see`; every Phase 4–6 function hides blocked people both ways; no block API, no screen | `block_user` / `unblock_user` / `get_blocked_accounts` (writes only through them; follows removed both ways), More options → Block, Blocked accounts in Privacy & safety |
| Private mode | `visibility` setting (Privacy screen); `get_profile`, feeds, pick detail, saves, notifications, lists and Discover all apply `_can_see` | table policies on `picks` and `pick_tags`, column-limited `profiles`, `get_my_profile` and `get_profile_picks` (replacing direct reads) |
| Your data | nothing | `export_my_data`, Download my data, the `delete-account` Edge Function, Delete account, retired list addresses |
| Abuse controls | 20 custom spots a day, 30 lists a day, push throttles for `followed` and `saved_pick` | 50 new dishes a day, 10 + 10 tags per pick, photo file caps per person, throttles for follow requests and Save all pushes, 20 reports a day, 5 exports a day |

## Known gaps: closed or deferred

| Gap (`docs/known-gaps.md`) | Phase 7 |
|---|---|
| Revoke default `TRUNCATE` grants on the remaining tables | Closed, Task 1 |
| Enforce private profiles and blocks in `picks` / `profiles` / `activities` policies; add `get_profile_picks` | Closed, Task 1 (`activities` was already own-rows-only since Phase 4) |
| Tag ownership when a personal tag changes after it is attached | Closed, Task 1: tags are written only through `create_personal_tag`; there is no rename or delete in the MVP, so ownership can't change |
| Discover: a profile load error shows "Set your home city…" | Closed, Task 10 |
| Deleting an account frees its list slugs (R10) | Closed, Task 6 (`retired_list_slugs`) |
| Report this list (web footer and app) | Closed, Tasks 8 and 11 |
| A flagged owner's shared lists: do they stay live? | Decided (R12 kept, Decision 2); no code change |
| Lists made while public keep their guessable slug after going private | Decided: kept, so links already sent keep working (Decision 1); no code change |
| Throttle follow-request and Save all pushes | Closed, Task 5 |
| Avatar and pick-photo storage quotas; limits on new dishes and tags per pick | Closed, Task 5 |
| A followed `flagged` account on the Following feed, profile and pick detail | Decided (Decision 2); Task 3 changes people search, Task 5 makes them quiet |
| `dish_stats` as a materialised view (and the spec's `place_stats`, never built) | **Deferred to Phase 8 (before launch):** the live view is correct and fast at MVP size, and a materialised one would delay the count changes this phase exists to show (Decision 14) |
| Discover's live count aggregate is slow at world scale | **Deferred to Phase 8 (before launch):** same reason; measured fine at city scale |
| Server-side EXIF stripping of pick photos | **Deferred to Phase 8:** the app always re-encodes; a modified client could only expose its own data; server-side image processing arrives with Storage image transforms in the cloud |
| Integration cases for blocked-person paths | Closed, Task 2 |
| "Make it a Final Meal instead": second call fails silently | Closed, Task 10 |
| Onboarding resume gaps (`routeFor`) | **Deferred to Phase 8 polish:** needs a stored onboarding step; Skip and Edit profile already cover both cases |
| Notifications cursor tiebreak | **Deferred (unchanged):** still at most one notifying activity per recipient per transaction |

## Global Constraints

- **All Phase 1–6 constraints and `CLAUDE.md` rules apply:**
  - tokens only (the mobile and web `no-raw-colours` tests cover every new file); Instrument Serif, Newsreader and Manrope; ember `#C04B28` and ember glow `#E8693F` are the only accents; the danger red is the existing `danger` token (`#FF7A6B` on the Privacy board's `Delete account`)
  - Supabase is codified: new migrations only (timestamps after `20261206100000`), `security definer` functions with `set search_path = ''`, execute revoked from `public` and `anon` (and `authenticated` for internal and service functions) and granted as stated, every change recorded in `docs/ops/supabase.md` in the same commit; spec changes in the same commit as the code
  - use the pinned CLI via `pnpm exec supabase` / `db:*`; regenerate `packages/api/src/database.types.ts` with it; never commit `.env*` files or keys
  - commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
- **Branch:** `phase-7-trust-safety` from `main` (Phases 1–6 merged). No merge into `main` without Josie's OK. Check CI after every push. Tasks run one at a time (one shared local database).
- **Expo Go only.** No native module Expo Go does not ship; add packages only with `expo install`. Real attestation (App Attest, Play Integrity) needs development builds and is Phase 8.
- **No current location, ever** (unchanged; the `no-location` scans cover new files).
- **Who sees what (the one rule, `_can_see`):** a person's picks, bio and home city are visible to themselves, to anyone when they are public, and to active followers when they are private; never across a block in either direction. Name, @username, photo and visibility are visible to everyone except across a block. Personal tags only to their owner. `trust_level` and every other profile column only through functions, never to other people.
- **Trust rule** (spec §4, exact): `new` becomes `trusted` when all hold: `profiles.created_at <= now() - interval '3 days'`; `avatar_path is not null` or a non-blank `bio`; at least 2 picks at 2 different places; at least one `device_attestations` row with `result = 'passed'`; not flagged. Trust is **sticky**: a trusted account stays trusted unless flagged. `flagged` comes only from the report rule or a moderator; unflagging returns the account to `new` and re-evaluates it at once.
- **Flagged accounts:** never counted (already true); hidden on Discover (already true), in list search (R11), in people search and suggestions except to the flagged person and people who actively follow them; their activities notify and push nobody except `follow_accepted`; their links still open (R12); followers still see them in the Following feed, on their profile and in pick detail. Nothing tells the flagged person (no step-up verification until an SMS provider exists; Decision 4).
- **Reports:** targets `pick`, `profile`, `list`, `place`; reasons `spam`, `offensive`, `harassment`, `private_info`, `undisclosed_owner`, `other`; optional details ≤ 500 characters; only things the reporter can see; never your own things; one open report per reporter and target; at most **20 new reports per person per rolling 24 hours** (`report_limit`). Reports are write-only for clients.
- **Auto-flag:** an account is flagged when **3 different `trusted` reporters** have `open` reports against it (its profile, any of its picks or lists) created in the last **30 days**.
- **Blocks:** written only through `block_user` / `unblock_user`. Blocking removes every follow row between the two (either direction, any status); unblocking restores nothing. The blocked person is never told.
- **Deletion:** needs a fresh sign-in code (the JWT's newest `amr` entry with `method = 'otp'` no older than **10 minutes**, else `reauth_required`). Immediate and permanent. Order: storage files, then the auth user (which cascades). Safe to retry after a partial failure.
- **Limits:** 50 new dishes per person per rolling 24 hours (`dish_limit`; picking an existing dish never counts); at most 10 global tags and 10 personal tags per pick (`too_many_tags`); at most 3 files in a person's avatar folder and 1,000 in their pick-photo folder (storage policy refusal); 5 data exports per rolling 24 hours (`export_limit`); 10 attestation calls per rolling 24 hours (`attest_limit`, silent in the app); `follow_requested` pushes and `saved_from_list` pushes at most once per person and target per 24 hours.
- **Not built this phase** (hide the controls):
  - Muted words (on the Privacy board, not in the spec; Decision 8)
  - phone step-up verification (needs an SMS provider; Decision 4)
  - owner self-disclosure (Decision 11); the report reason `undisclosed_owner` covers it for now
  - an admin dashboard, report emails, a web account-deletion page (Phase 8 store requirement), real Apple / Google attestation (Phase 8)
  - Support, Help, Terms and Privacy Policy rows (Phase 8)
- **Errors:** new codes, each in `FriendlyCode` with copy (Tasks 2–7): `cannot_block_self` (the `unknown` copy), `report_limit` (`You’ve sent a lot of reports today. Try again tomorrow.`), `report_target_unavailable` (`That isn’t available any more.`), `invalid_report` (the `unknown` copy), `dish_limit` (`You’ve added a lot of dishes today. Try again tomorrow.`), `too_many_tags` (`Up to 10 tags from the list and 10 of your own.`), `export_limit` (`You’ve downloaded your data a few times today. Try again tomorrow.`), `reauth_required` (`For your safety, enter a new code first.`).
- **Copy:** quote canvas copy exactly, with typographic punctuation (’ “ ” …). Copy not on the canvas is pinned in the task that uses it and listed in Decision 16.

## Review Focus

1. **Reading the tables directly.** A script with the anon key or a signed-in token (not the app) asks PostgREST for `picks?user_id=eq.<Priya>`, `pick_tags`, `profiles?select=bio,home_place_text,trust_level`, or a blocker's picks: it gets nothing (or a permission error), while the app's own reads keep working. Pinned in Task 1 (pgTAP and a raw-REST integration test).
2. **Deleting an account leaves nothing behind and breaks nothing.** No table row references the person; both storage folders are empty; other people keep their saves (without the "via"); old links say `This list isn’t available.` and the address is never handed out again; a deletion that failed half-way can be run again; a still-valid token of the deleted person can't write. Pinned in Task 6.
3. **Trust moves counts, and only counts.** A new account's picks still show on its profile, in its shared lists and in its followers' feeds; when it becomes trusted every count (pick detail, Discover, Nearby) moves at once, and flagging moves them back. A flagged account is never promoted by the triggers or the sweep. Pinned in Task 3.
4. **Abusing the safety tools.** Brand-new accounts ganging up to flag someone (they don't count), report spam (limit, duplicates), reporting something you can't see (refused exactly like a missing thing, so it reveals nothing), blocking yourself, block/unblock loops (no notifications either way), and a flagged account spamming follow requests (quiet). Pinned in Tasks 2, 4 and 5.
5. **Stale or borrowed sessions on destructive actions.** Deleting with a session older than 10 minutes asks for a new code; exporting or deleting while signed out is refused; a second tap on Delete doesn't run twice. Pinned in Tasks 6, 7 and 9.

---

### Task 1: Private accounts and blocks enforced at the table level (database + API)

**Files:**
- Create: migration `supabase/migrations/20261207090000_private_reads.sql`, `supabase/tests/database/private_reads.test.sql`, `packages/api/src/private-reads.integration.test.ts`
- Modify: `supabase/tests/database/rls.test.sql` and `profiles.test.sql` (the new policies and grants), `packages/api/src/profile.ts` (`getMyProfile` reads `get_my_profile`) and `picks.ts` (`getProfilePicks` reads `get_profile_picks`) with their unit tests, `packages/api/src/stats.integration.test.ts` (anon now counts only public people's picks), `packages/api/src/database.types.ts`, `docs/ops/supabase.md` (Row-level security table, Profile writes, a new "Private reads" section, the TRUNCATE known gap closed), the spec §4 (`profiles` row: which columns anyone can read) and §5.5 (Timing: enforced), `docs/known-gaps.md` (remove the three items in "Phase 3 and Phase 7: privacy and safety")

**Interfaces:**
- **SQL:**
  - `create schema private;` `grant usage on schema private to anon, authenticated;` (not in `[api] schemas`, so PostgREST never exposes it)
  - `private.can_see(p_owner uuid) returns boolean` — `stable`, `security definer`, `search_path = ''`; `public._can_see((select auth.uid()), p_owner)`; execute granted to `anon`, `authenticated`
  - `private.not_blocked(p_other uuid) returns boolean` — the same style; `not public._is_blocked((select auth.uid()), p_other)` (true for `anon`)
  - `picks`: drop `picks_select`; `create policy picks_select_visible … for select to anon, authenticated using (user_id = (select auth.uid()) or private.can_see(user_id))`
  - `pick_tags`: drop `pick_tags_select`; new `pick_tags_select_visible` using `exists (select 1 from public.tags t where t.id = tag_id) and exists (select 1 from public.picks p where p.id = pick_id)` (both run under the caller's policies)
  - `profiles`: `revoke select on public.profiles from anon, authenticated`; `grant select (id, username, display_name, avatar_path, visibility) on public.profiles to anon, authenticated`; drop `profiles_select`, create `profiles_select_visible` using `id = (select auth.uid()) or private.not_blocked(id)`
  - `public.get_my_profile()` (`authenticated`, `stable`) returns `table (id uuid, username text, display_name text, bio text, avatar_path text, home_city_id uuid, home_city_label text, show_home_city boolean, visibility public.profile_visibility, onboarded_at timestamptz)`; no row without a profile
  - `public.get_profile_picks(p_user_id uuid)` (`authenticated`, `stable`) returns the `PickColumns` shape `(pick_id, tier, slot, note, photo_path, original_dish_name, created_at, dish_id, dish_name, place jsonb, tags jsonb)`: nothing unless `_can_see(caller, p_user_id)`; finals by slot then honorables newest first; `place` through `mask_place`; `tags` from `_pick_tags_json(pick, p_user_id = caller)`
  - tags: drop `tags_insert_own_personal`, `tags_update_own_personal`, `tags_delete_own_personal`; revoke `insert, update, delete` on `tags` from `anon`, `authenticated` (`create_personal_tag` stays the only door)
  - `revoke select, insert, update, delete on public.dish_stats from anon, authenticated` (no client reads it; as a security-invoker view it would now count per viewer)
  - a `do` block revoking `truncate` on every table in schema `public` from `anon` and `authenticated`
- **API:**
  - `getMyProfile(client)` keeps its signature and `MyProfile`; reads `get_my_profile` (GET rpc, `.retry(false)`) plus the existing three counts
  - `getProfilePicks(client, userId)` keeps its signature; one call to `get_profile_picks`, mapped with `toPickFromColumns` (no `getProfile` round trip)

- [ ] **Step 1: Write the failing tests.**
  - **`private_reads.test.sql`** (seed; Priya is private with no approved follower; Josie and Sam have requested):
    - `select count(*) from picks where user_id = <Priya>` is 0 as `anon`, Mike, Josie and Sam, and 2 as Priya; after Priya approves Josie (`respond_follow_request`), 2 as Josie
    - `pick_tags` joined to Priya's picks: 0 rows as `anon`
    - as superuser insert a block Josie → Ari: as Ari, Josie's picks 0 and `select id from profiles where id = <Josie>` 0 rows; as Josie, Ari's picks 0 and profile 0 rows; as Mike, both visible
    - as `anon` and as Mike: `select id, username, display_name, avatar_path, visibility from profiles` returns 7 rows; `select bio from profiles`, `select home_place_text …`, `select trust_level …` each raise `42501`
    - `get_my_profile()` as Priya: bio `Dumplings are a personality.`, `home_city_label` `Vancouver, BC, Canada`; `anon` can't execute it
    - `get_profile_picks(<Priya>)` as Mike: 0 rows; as Priya: 2 rows, `Xiao Long Bao` first; `get_profile_picks(<Josie>)` as Mike: 17 rows, none of whose tags has `kind = 'personal'`; as Josie: `late-night` present
    - `has_schema_privilege('anon', 'private', 'usage')`; `private.can_see` and `private.not_blocked` exist and nothing named `can_see` exists in `public` (the integration test below checks PostgREST can't reach it)
    - no row in `information_schema.role_table_grants` with `table_schema = 'public'`, `privilege_type = 'TRUNCATE'` and grantee `anon` or `authenticated`
    - as Mike, `insert into tags (kind, name, owner_id) values ('personal','x',<Mike>)` and an update of his own tag raise `42501`; `create_personal_tag('x')` still works
    - as Mike, `select * from dish_stats` raises `42501`; `get_pick_detail(<Josie's Pork Gyro>)` still returns `final_count = 2` (definer functions unaffected)
  - **Unit:** `getMyProfile` maps the rpc row (`home_city_id` + `home_city_label` → `homeCity`); `getProfilePicks` calls `get_profile_picks` once and maps rows
  - **`private-reads.integration.test.ts`** (raw `fetch` to `${apiUrl()}/rest/v1/…` with the anon key, and with a fresh user's token): `picks?user_id=eq.<Priya>&select=id` → `[]`; `profiles?select=bio` → status 401 or 403; `rpc/can_see` → 404; a fresh user's `getMyProfile` and `getMyPicks` still work; `getProfilePicks(<Priya>)` → `[]`
- [ ] **Step 2: Run the tests.** `pnpm db:reset </dev/null && pnpm db:test`; `pnpm --filter @finalmeal/api test`; `pnpm env:local && pnpm --filter @finalmeal/api test:integration`. Expected: FAIL.
- [ ] **Step 3: Implement** the migration, API changes, docs and spec lines; regenerate the types.
- [ ] **Step 4: Run the tests again**, plus every API integration suite (`pnpm --filter @finalmeal/api test:integration`), `pnpm --filter @finalmeal/web test:e2e` (the web list reads through functions and must not change) and `pnpm lint && pnpm typecheck`. Expected: PASS. Run `pnpm db:reset </dev/null` afterwards.
- [ ] **Step 5: Commit.** `Enforce private accounts and blocks on the tables themselves`

### Task 2: Blocks (database + API)

**Files:**
- Create: migration `supabase/migrations/20261207100000_blocks.sql`, `supabase/tests/database/blocks.test.sql`, `packages/api/src/blocks.ts` (+ `blocks.test.ts`), `packages/api/src/blocks.integration.test.ts`
- Modify: `supabase/tests/database/rls.test.sql`, `packages/api/src/errors.ts`, `friendly.ts` (+ tests), `index.ts`, `database.types.ts`, `docs/ops/supabase.md` (a "Blocks" section; RLS table row), the spec §4 (`blocks`: written only through functions; follows removed), `docs/known-gaps.md` (remove the blocked-person integration item)

**Interfaces:**
- **SQL** (all `authenticated` only):
  - `public.block_user(p_user_id uuid) returns void`: `not_authenticated` (42501); `profile_not_found` (caller has no profile); `cannot_block_self`; `profile_unavailable` (no such profile); otherwise, taking `follow_user`'s advisory lock (`hashtextextended('follow_user:' || uid, 0)`) for both people in uuid order, so a follow by either side can't slip in between, insert the block (idempotent) and delete every `follows` row between the two in either direction
  - `public.unblock_user(p_user_id uuid) returns void`: deletes the caller's block row if any; never restores follows
  - `public.get_blocked_accounts() returns table (id uuid, username text, display_name text, avatar_path text, blocked_at timestamptz)` (`stable`): people the caller blocked, newest first
  - drop `blocks_own`; create `blocks_select_own` (`blocker_id = auth.uid()`); revoke `insert, update, delete` on `blocks` from `anon`, `authenticated`
- **API (`blocks.ts`):** `blockUser(client, id: string): Promise<void>`; `unblockUser(client, id: string): Promise<void>`; `interface BlockedAccount extends PersonSummary { blockedAt: string }`; `getBlockedAccounts(client): Promise<BlockedAccount[]>` (GET, `.retry(false)`). `FriendlyCode` gains `cannot_block_self`.

- [ ] **Step 1: Write the failing tests.**
  - **`blocks.test.sql`:**
    - as Josie, `block_user(<Ari>)`: one `blocks` row; every `follows` row between Josie and Ari (both directions) is gone; Mike's follows untouched; calling it again changes nothing
    - as Josie, `block_user(<Josie>)` raises `cannot_block_self`; an unknown id raises `profile_unavailable`; `anon` cannot execute any of the three
    - as Sam, `block_user(<Priya>)` deletes Sam's pending request
    - as Josie, `insert into blocks` and `delete from blocks` raise `42501`; as Ari, `select * from blocks` sees 0 rows
    - after the block, as Ari: `get_profile(<Josie>)` no row; `follow_user(<Josie>)` raises `profile_unavailable`; `search_people('josie')` has no Josie; `get_shared_list('josies-vancouver')` raises `list_not_found`; `following_feed()` has nothing by Josie
    - block, unblock and block again: no `activities`, `notifications` or `push_outbox` rows are written for either person
    - `get_blocked_accounts()` as Josie: Ari with `blocked_at`; after `unblock_user(<Ari>)`: empty, Ari sees Josie's profile again, and the follows are still gone
  - **Unit:** the three wrappers send `p_user_id`; rows map to `BlockedAccount` with an avatar URL; `cannot_block_self` copy
  - **Integration** (the known-gap cases): two fresh users A and B, A follows B; B `blockUser(A)`: `getProfile` is `null` both ways, `getProfilePicks` is `[]`, `followUser` by A raises `profile_unavailable`; with B private, A requests, then B blocks A and `respondFollowRequest(A, true)` raises `request_not_found` (the request is gone); `unblockUser` lets `getProfile` return again
- [ ] **Step 2: Run the tests.** As Task 1 (`-- blocks`). Expected: FAIL.
- [ ] **Step 3: Implement**, regenerate the types, add the doc and spec lines.
- [ ] **Step 4: Run the tests again**, plus `pnpm --filter @finalmeal/api test:integration -- social` and `pnpm lint && pnpm typecheck`. Expected: PASS. `pnpm db:reset </dev/null` afterwards.
- [ ] **Step 5: Commit.** `Block and unblock people through functions that also end follows`

### Task 3: Trust levels and device attestation (database + Edge Function + API)

**Files:**
- Create: migration `supabase/migrations/20261207110000_trust_levels.sql`, `supabase/tests/database/trust.test.sql`, `supabase/functions/_shared/attestation.ts`, `supabase/functions/attest-device/index.ts`, `scripts/attestation.test.mjs`, `packages/api/src/trust.ts` (+ `trust.test.ts`), `packages/api/src/trust.integration.test.ts`
- Modify: `supabase/config.toml` (`[functions.attest-device] verify_jwt = true`), `supabase/seed.sql` (below), `supabase/tests/database/seed.test.sql`, `packages/api/src/index.ts`, `database.types.ts`, `docs/ops/supabase.md` (Extensions: `pg_cron`; a "Trust levels and attestation" section; Edge Functions; Secrets: `ATTESTATION_VERIFIER`), the spec §3 (the trust job is a `pg_cron` SQL job, not an Edge Function), §4 (Trust levels: sticky, when it is evaluated, `trust_events`) and §8 (the dev verifier), `.env.example` comment for `ATTESTATION_VERIFIER`

**Interfaces:**
- **SQL:**
  - `create extension if not exists pg_cron with schema pg_catalog;` (if the local image refuses it, record a ruling and run the sweep from `pnpm mod -- trust-refresh` instead; never block on it)
  - `public.trust_events (id uuid pk, user_id uuid references profiles on delete cascade, from_level trust_level, to_level trust_level, reason text check in ('rule', 'reports', 'moderator'), note text, created_at timestamptz)`; RLS on, no policies, all privileges revoked from clients
  - `public._trust_rule_met(p_user uuid) returns boolean` — `stable`; the Global Constraints rule, ignoring the current level. Internal.
  - `public._evaluate_trust(p_user uuid) returns public.trust_level` — promotes `new` → `trusted` (writing a `rule` event) when the rule is met; never touches `trusted` or `flagged`; returns the level. Internal.
  - `public._set_trust(p_user uuid, p_level public.trust_level, p_reason text, p_note text default null) returns void` — writes the level and an event when it changes; moving to `new` calls `_evaluate_trust` straight after. Internal (Task 4 and the moderation functions use it).
  - triggers (`after`, `for each row`, only while the profile is `new`): `picks_evaluate_trust` after insert on `picks`; `profiles_evaluate_trust` after update of `bio`, `avatar_path` on `profiles`; `device_attestations_evaluate_trust` after insert on `device_attestations`
  - `public.refresh_trust_levels() returns integer` (`service_role`) — evaluates every `new` profile with `created_at <= now() - interval '3 days'`; returns how many were promoted; `select cron.schedule('refresh-trust-levels', '17 * * * *', 'select public.refresh_trust_levels()')`
  - `public.record_attestation(p_user_id uuid, p_platform text, p_result text) returns text` (`service_role`): `invalid_attestation` unless platform is `ios`/`android` and result `passed`/`failed`/`unsupported`; `attest_limit` after 10 rows for the person in 24 hours; when a `passed` row for that platform exists in the last 24 hours, returns `passed` without a new row; else inserts and returns the result
  - `public.search_people`: `drop` and recreate with the same columns, body and grants, adding: a `flagged` person appears only to themselves and to people who actively follow them
- **Seed:** Sam's profile `created_at = now() - interval '10 days'` (Sam stays `new`: one pick, no bio, no photo, no attestation); every seeded `trusted` person gets one `passed` attestation row (`ios`).
- **Edge Function `attest-device`** (POST, the caller's JWT): reads the user with `GET /auth/v1/user`; body `{ platform: 'ios' | 'android', token?: string | null }`; verifies with the verifier; calls `record_attestation` with the service key; answers `200 { result }`, `400 { error: 'invalid_attestation' }`, `401 { error: 'unauthorized' }`, `429 { error: 'attest_limit' }`.
- **`_shared/attestation.ts`** (no Deno APIs): `type AttestationResult = 'passed' | 'failed' | 'unsupported'`; `interface Verifier { name: 'dev' | 'none'; verify(input: { platform: string; token: string | null }): Promise<AttestationResult> }`; `devVerifier` (always `passed`); `noneVerifier` (always `unsupported`); `verifierFromEnv(env: { ATTESTATION_VERIFIER?: string; SUPABASE_URL?: string }): Verifier` — unset: `dev` on a local stack (reuse `isLocalStack` from `_shared/geocoder.ts`), `none` elsewhere; `dev` asked for on a hosted stack gives `none` with one warning.
- **API (`trust.ts`):** `type AttestationResult = 'passed' | 'failed' | 'unsupported'` (its own copy; the Edge Function's is in `_shared`); `attestDevice(client, platform: 'ios' | 'android', token?: string | null): Promise<AttestationResult>` via `client.functions.invoke('attest-device')`; any failure throws `ApiError` (`network`, `unknown`).

- [ ] **Step 1: Write the failing tests.**
  - **`trust.test.sql`** (a fresh user U made in the test, `created_at` set by the superuser):
    - U 10 days old, one pick: `new`; a second pick at the same place: `new`; one at a second place: still `new` (no bio, photo or attestation)
    - add a bio of only spaces: `new`; a real bio: `new` (no attestation); `record_attestation(U, 'ios', 'failed')`: `new`; `record_attestation(U, 'ios', 'passed')`: `trusted`, and `trust_events` has one `rule` row
    - the same with `avatar_path` instead of a bio
    - U 2 days old with everything else met: `new`; backdate to 4 days; `refresh_trust_levels()` returns 1 and U is `trusted`; a second run returns 0
    - **counts move:** before promotion U adds Pork Gyro as a Final Meal and `dish_stats` for Pork Gyro has `final_count = 2`; after promotion, 3; `get_pick_detail` agrees; superuser sets U `flagged`: back to 2
    - a `flagged` U that meets the rule is never promoted by a trigger or the sweep; `_set_trust(U, 'new', 'moderator')` re-evaluates and promotes at once
    - sticky: a trusted U removes picks until one is left and stays `trusted`
    - U's picks still appear in `get_profile_picks(U)` as Mike, in Mike's `following_feed()` when Mike follows U, and in U's shared list, while U is `new`
    - `record_attestation`: an 11th call in 24 hours raises `attest_limit`; two `passed` calls in a day leave one row; `authenticated` cannot execute it or `refresh_trust_levels`
    - `cron.job` has one row named `refresh-trust-levels`
    - `search_people('sam')` as Mike finds Sam; after the superuser flags Sam, Mike doesn't, while a fresh user who actively follows Sam still does, and so does Sam himself
    - seed: Sam is `new` and 10 days old; the six trusted people each have a `passed` attestation
  - **`scripts/attestation.test.mjs`:** `verifierFromEnv({ SUPABASE_URL: 'http://kong:8000' }).name === 'dev'`; hosted URL → `none`; `ATTESTATION_VERIFIER=dev` with a hosted URL → `none`; `devVerifier.verify` → `passed`; `noneVerifier.verify` → `unsupported`
  - **Unit:** `attestDevice` sends `{ platform, token }`; a function error maps to `ApiError`
  - **`trust.integration.test.ts`:** a fresh user's `attestDevice(client, 'ios')` → `passed` (skip with a hint, like the geocode test, when the function isn't served); a second call → `passed` and still one row (read with the service key); a signed-out client → throws
- [ ] **Step 2: Run the tests.** `pnpm db:reset </dev/null && pnpm db:test`; `node --test scripts/attestation.test.mjs`; `pnpm --filter @finalmeal/api test`; `pnpm db:stop && pnpm db:start && pnpm env:local && pnpm --filter @finalmeal/api test:integration -- trust`. Expected: FAIL.
- [ ] **Step 3: Implement**, regenerate the types, add the doc and spec lines.
- [ ] **Step 4: Run the tests again**, plus every pgTAP suite (seed counts) and `pnpm lint && pnpm typecheck`. Expected: PASS. `pnpm db:reset </dev/null` afterwards.
- [ ] **Step 5: Commit.** `Earn trust by the spec's rule, with silent device checks and an hourly sweep`

### Task 4: Reports and moderation (core + database + API + `pnpm mod`)

**Files:**
- Create: `packages/core/src/safety.ts` (+ `safety.test.ts`), migration `supabase/migrations/20261207120000_reports.sql`, `supabase/tests/database/reports.test.sql`, `packages/api/src/reports.ts` (+ `reports.test.ts`), `scripts/moderation.mjs`, `scripts/moderation.test.mjs`
- Modify: `packages/core/src/index.ts`, `package.json` (`"mod": "node scripts/moderation.mjs"`), `packages/api/src/errors.ts`, `friendly.ts` (+ tests), `index.ts`, `database.types.ts`, `supabase/tests/database/rls.test.sql`, `docs/ops/supabase.md` (a "Reports and moderation" section; how to run `pnpm mod` locally and, in Phase 8, with the production connection string), the spec §4 (`reports` columns) and §2 (Authenticity: the report rule is the MVP's pattern check), `README.md` ("Moderation" paragraph)

**Interfaces:**
- **Core (`safety.ts`):**
  - `type ReportTarget = 'pick' | 'profile' | 'list' | 'place'`; `type ReportReason = 'spam' | 'offensive' | 'harassment' | 'private_info' | 'undisclosed_owner' | 'other'`
  - `REPORT_REASONS: ReadonlyArray<{ code: ReportReason; label: string }>`, in this order: `Spam or fake`, `Offensive or hateful`, `Harassment or bullying`, `Someone’s private information`, `Owner or staff, not disclosed`, `Something else`
  - `REPORT_DETAILS_MAX = 500`
  - `reportTitle(target: ReportTarget, username?: string): string` → `Report this pick`, `Report @alli` (profile), `Report this list`, `Report this spot`
- **SQL:**
  - `create type public.report_reason as enum (…the six…)`; on `reports`: rename `reason` → `details`, drop its not-null, keep the ≤ 500 check (and blank → null in the function); add `reason public.report_reason not null`; `reporter_id` becomes nullable with `on delete set null` (deleted accounts' reports stay, anonymised); add `resolved_at timestamptz`; indexes `(reporter_id, created_at desc)` and `(target_type, target_id)`; a unique partial index on `(reporter_id, target_type, target_id) where status = 'open'`
  - drop `reports_insert_as_reporter`; revoke all on `reports` from `anon`, `authenticated`
  - `public._report_target_owner(p_type report_target, p_id uuid) returns uuid` — the pick's `user_id`, the profile's `id`, the list's `owner_id`; null for a place. Internal.
  - `public.report_content(p_target_type public.report_target, p_target_id uuid, p_reason public.report_reason, p_details text default null) returns uuid` (`authenticated`):
    - `not_authenticated`, `profile_not_found` as usual
    - `report_target_unavailable` unless the caller can see it now: a pick with `_can_see(caller, owner)`; a profile with no block either way; an active list with no block either way with its owner (a turned-off list is unavailable); a place that exists and is not merged
    - `invalid_report` for the caller's own pick, profile or list, or details over 500
    - an open report by the caller on the same target: returns its id (no new row, no limit count)
    - `report_limit` after 20 reports by the caller in 24 hours
    - after insert, when the target has an owner, calls `_check_report_threshold(owner)`
  - `public._check_report_threshold(p_user uuid) returns void` — when 3 or more distinct reporters whose `trust_level = 'trusted'` have `open` reports created in the last 30 days against the user, their picks or their lists, and the user is not already flagged: `_set_trust(p_user, 'flagged', 'reports')`. Internal.
  - service-only (`service_role`; also callable by the `postgres` connection the script uses): `mod_list_reports(p_status public.report_status default 'open', p_limit integer default 50)` returning `(id, created_at, reason, details, status, target_type, target_id, target_label text, owner_username text, reporter_username text)` newest first (`target_label`: the dish and place for a pick, `@username` for a profile, the list title and slug, the place name and city); `mod_resolve_report(p_id uuid, p_status public.report_status) returns void` (`actioned` / `dismissed`; sets `resolved_at`); `mod_set_trust(p_username text, p_level public.trust_level, p_note text default null) returns void` (via `_set_trust`, reason `moderator`); `mod_turn_off_list(p_slug text) returns void`; `mod_whois(p_username text)` returning `(trust_level, created_at, event_at, from_level, to_level, reason, note)` (the level and up to 5 newest `trust_events`)
- **API (`reports.ts`):** `reportContent(client, input: { targetType: ReportTarget; targetId: string; reason: ReportReason; details?: string | null }): Promise<void>`. `FriendlyCode` gains `report_limit`, `report_target_unavailable`, `invalid_report`.
- **`scripts/moderation.mjs`:** `pnpm mod -- <command>`: `reports [open|actioned|dismissed]` (a table), `resolve <report-id> actioned|dismissed`, `flag @user [note]`, `unflag @user [note]`, `list-off <slug>`, `trust-refresh`, `whois @user` (trust level and the last 5 trust events). Connects with `DATABASE_URL`, or the local stack's database URL from `supabase status -o json` when unset; prints the target database host (never a password). Pure helper `parseModCommand(argv: string[]): { command: string; args: string[] } | { error: string }` exported for tests.

- [ ] **Step 1: Write the failing tests.**
  - **`safety.test.ts`:** the six reasons in order with their labels; every `reportTitle` form
  - **`reports.test.sql`:**
    - as Mike, `report_content('pick', <Josie's Pork Gyro>, 'spam')` returns an id; the same again returns the same id and adds no row; with details of 501 characters raises `invalid_report`; `'   '` details store null
    - as Mike, a pick of Priya's: `report_target_unavailable`; an unknown uuid: the same; `josies-old-list` (inactive): the same; Josie's own pick as Josie: `invalid_report`
    - Josie blocks Mike (superuser insert): as Mike, reporting Josie's profile gives `report_target_unavailable`
    - a fresh user's 21st report in one transaction raises `report_limit`
    - **auto-flag:** Mike and Ari report Sam's Omakase pick: Sam stays `new`; Dev reports Sam's profile: Sam is `flagged` with a `reports` event; three fresh `new` reporters reporting Alli leave Alli `trusted`; dismissing one of the three (`mod_resolve_report`) before the third keeps the account unflagged
    - `mod_set_trust('samokafor', 'new')` unflags Sam (and he stays `new`); `mod_list_reports()` shows target labels `Omakase · Miku` and `@samokafor`; `mod_turn_off_list('josies-sushi')` turns it off
    - as `authenticated`: `select` and `insert` on `reports` raise `42501`; no `mod_*` function is executable by `anon` or `authenticated`
    - deleting the reporter's auth user keeps the report with `reporter_id` null
  - **Unit:** `reportContent` sends the four `p_` arguments (`p_details: null` when blank); the three new friendly codes
  - **`scripts/moderation.test.mjs`:** `parseModCommand(['flag', '@samokafor'])` → `{ command: 'flag', args: ['samokafor'] }`; `['resolve', 'x', 'maybe']` → an error; `['whois', '@samokafor']` → `{ command: 'whois', args: ['samokafor'] }`; `[]` → the usage text
- [ ] **Step 2: Run the tests.** `pnpm --filter @finalmeal/core test`; `pnpm db:reset </dev/null && pnpm db:test`; `node --test scripts/moderation.test.mjs`; `pnpm --filter @finalmeal/api test`. Expected: FAIL.
- [ ] **Step 3: Implement**, regenerate the types; try `pnpm mod -- reports` against the local stack.
- [ ] **Step 4: Run the tests again**, plus `pnpm lint && pnpm typecheck`. Expected: PASS. `pnpm db:reset </dev/null` afterwards.
- [ ] **Step 5: Commit.** `Report picks, people, lists and spots, flag on repeated reports, and moderate from the command line`

### Task 5: Abuse limits, push throttles and quiet flagged accounts (database)

**Files:**
- Create: migration `supabase/migrations/20261207130000_abuse_limits.sql`, `supabase/tests/database/abuse_limits.test.sql`
- Modify: `supabase/tests/database/storage.test.sql`, `pick_photos.test.sql`, `notifications.test.sql`, `packages/api/src/errors.ts`, `friendly.ts` (+ tests), `packages/api/src/picks.test.ts` (the two codes reach `throwPickError`), `docs/ops/supabase.md` (Storage buckets: the caps; Notifications and push: the new throttles and quiet rule), `docs/known-gaps.md` (remove the closed throttle, quota and tag-limit items)

**Interfaces:**
- **SQL:**
  - `public._resolve_dish` (or wherever `add_pick` creates a dish; `create or replace` keeping signatures): before inserting a new dish, `dish_limit` when the caller has created 50 or more dishes in the last 24 hours. Add `dishes.created_by uuid references profiles on delete set null` (null for old rows) and index `(created_by, created_at)`. Clients never see it: `revoke select on public.dishes from anon, authenticated` and grant `select (id, place_id, name, name_key, merged_into_id, created_at, updated_at)` back, as `places` does for its `created_by`.
  - `public._set_pick_tags`: `too_many_tags` when more than 10 global tag ids or more than 10 personal tag names are given (after de-duplication)
  - storage policies `avatars_insert_own` and `pick_photos_insert_own` (drop and recreate with the same rules) add: fewer than 3 (avatars) / 1,000 (pick-photos) objects already in the caller's folder
  - `public.list_save_push_log (actor_id uuid, list_id uuid references shared_lists on delete cascade, last_pushed_at timestamptz, primary key (actor_id, list_id))`, no client access
  - `public._fan_out_activity`: `create or replace` keeping the body, adding: `follow_requested` uses `follow_push_log` like `followed` (one push per pair per 24 hours across both types); `saved_from_list` uses `list_save_push_log`; when the actor is `flagged` and the type is not `follow_accepted`, no notification and no push
  - `public._push_still_wanted`: also false when the actor is now `flagged` (a push queued before the flag is skipped)
- **API:** `FriendlyCode` gains `dish_limit` and `too_many_tags`.

- [ ] **Step 1: Write the failing tests.**
  - **`abuse_limits.test.sql`:** a fresh user adds 50 picks with new dish names (the superuser may lift the custom-spot cap by creating places directly); the 51st with a new name raises `dish_limit`; picking an existing dish still works; 11 global tag ids raise `too_many_tags`, 10 work; 11 personal names raise it, 10 work; `update_pick` the same
  - **storage:** a fresh user's 4th object in `avatars/<uid>/` is refused; with 1,000 rows in `pick-photos/<uid>/` (inserted by the superuser) the next upload is refused; other people's folders don't count
  - **throttles:** Sam requests Priya, cancels, requests again: one `push_outbox` row for Priya in 24 hours (Priya has a push token in the test); Mike `save_list('josies-vancouver')`, unsaves every dish, `save_list` again: two `saved_from_list` activities, one push
  - **quiet:** a flagged fresh user follows Josie: no notification and no push for Josie; Josie (public) is followed; a flagged user accepting Mike's request still notifies Mike; a push queued before the actor was flagged is `skipped` by `claim_push_batch`
- [ ] **Step 2: Run the tests.** `pnpm db:reset </dev/null && pnpm db:test`; `pnpm --filter @finalmeal/api test`. Expected: FAIL.
- [ ] **Step 3: Implement**, regenerate the types, add the doc lines.
- [ ] **Step 4: Run the tests again**, plus `pnpm --filter @finalmeal/api test:integration -- picks social` and `pnpm lint && pnpm typecheck`. Expected: PASS. `pnpm db:reset </dev/null` afterwards.
- [ ] **Step 5: Commit.** `Cap new dishes, tags and photo files, throttle request and Save all pushes, and quiet flagged accounts`

### Task 6: Delete account (database + Edge Function + API)

**Files:**
- Create: migration `supabase/migrations/20261207140000_account_deletion.sql`, `supabase/tests/database/account_deletion.test.sql`, `supabase/functions/_shared/account-deletion.ts`, `supabase/functions/delete-account/index.ts`, `scripts/account-deletion.test.mjs`, `packages/api/src/account.ts` (+ `account.test.ts`), `packages/api/src/account.integration.test.ts`
- Modify: `supabase/config.toml` (`[functions.delete-account] verify_jwt = true`), `supabase/tests/database/shared_lists.test.sql` (a retired slug is skipped), `packages/api/src/errors.ts`, `friendly.ts` (+ tests), `index.ts`, `database.types.ts`, `docs/ops/supabase.md` (an "Account deletion" section: what is deleted, what is kept, the order, how to retry), the spec §4 (`shared_lists`: slugs of deleted lists are retired) and §1.1, `docs/known-gaps.md` (remove R10; add under Phase 8: "Google Play needs a web page where people can ask to delete their account" and "Email a confirmation when an account is deleted")

**Interfaces:**
- **SQL:**
  - `public.retired_list_slugs (slug extensions.citext primary key, retired_at timestamptz not null default now())`, no client access
  - trigger `shared_lists_retire_slug` after delete on `shared_lists` (any path, including the cascade): inserts the old slug (`on conflict do nothing`)
  - `share_list` (`create or replace`, same signature and body otherwise): a slug counts as taken when it is in `shared_lists` **or** `retired_list_slugs`
  - Deleted with the auth user (existing cascades, asserted by the test): profile, picks and their tags, personal tags, follows both ways, saves, blocks both ways, shared lists, activities by or about them and their notifications, notifications, push tokens and logs, preferences, attestations, trust events, data-export log. Kept, anonymised: reports they filed (`reporter_id` null, Task 4), custom spots they added (`created_by` null), dishes they introduced (`created_by` null, Task 5), other people's saves via their picks (`via_*` null). Kept as is: reports about them (ids and reasons only).
- **`_shared/account-deletion.ts`** (no Deno APIs):
  - `lastOtpAt(jwtPayload: unknown): number | null` — the largest `timestamp` among `amr` entries with `method === 'otp'`
  - `isFreshSignIn(payload: unknown, nowSeconds: number, maxAgeSeconds = 600): boolean`
  - `removeUserFiles(deps: { fetch: typeof fetch; url: string; serviceKey: string }, userId: string): Promise<number>` — for `avatars` and `pick-photos`: `POST /storage/v1/object/list/<bucket>` with `{ prefix: '<uid>/', limit: 100, offset: 0 }` repeatedly, `DELETE /storage/v1/object/<bucket>` with `{ prefixes: [...] }` per batch, until a list is empty; returns how many were removed; throws on any non-2xx
  - `deleteAuthUser(deps, userId): Promise<void>` — `DELETE /auth/v1/admin/users/<uid>` (hard delete); a 404 counts as done
- **Edge Function `delete-account`** (POST, the caller's JWT): `GET /auth/v1/user` (401 when it fails); decode the JWT payload; `403 { error: 'reauth_required' }` unless `isFreshSignIn`; `removeUserFiles`; `deleteAuthUser`; `200 { deleted: true }`; any failure `500 { error: 'delete_failed' }` (safe to call again).
- **API (`account.ts`):** `deleteMyAccount(client): Promise<void>` (invokes the function; `reauth_required` → `ApiError('reauth_required')`, else `unknown` / `network`; it does not sign out, the app does). `FriendlyCode` gains `reauth_required`.

- [ ] **Step 1: Write the failing tests.**
  - **`account_deletion.test.sql`** (seed; the superuser deletes Josie's `auth.users` row):
    - for every foreign key in schema `public` that references `public.profiles`, no row has Josie's id (loop over `pg_constraint`, so a future table is covered)
    - `retired_list_slugs` holds `josies-vancouver`, `josies-sushi`, `josies-ramen`, `josies-old-list`; as Mike, `share_list(<a Vancouver filter>, 'Josie’s Vancouver')` gets `josies-vancouver-2`; `get_shared_list('josies-vancouver')` raises `list_not_found`
    - Mike's save of Pork Gyro still exists with `via_pick_id` and `via_user_id` null; Pork Gyro's dish row still exists; the Skewers place still exists
    - a report Josie filed before the delete is still there with `reporter_id` null
    - a report about Josie's profile is still there
  - **`scripts/account-deletion.test.mjs`:** `lastOtpAt` picks the newest `otp` entry and ignores `password`; `isFreshSignIn` at 599 s true and 601 s false, and false with no `amr`; `removeUserFiles` with a fake `fetch` that lists 150 then 0 files removes 150 in two batches and throws on a 500; `deleteAuthUser` treats 404 as done
  - **Unit:** `deleteMyAccount` maps a `reauth_required` function error and a network failure
  - **`account.integration.test.ts`** (skip with a hint when the function isn't served): a fresh user (signed in by code just now) uploads an avatar and a pick photo, adds two picks, shares a list, follows Josie and files a report; `deleteMyAccount` resolves; with the service key: both storage folders list empty, `profiles?id=eq.<uid>` is empty, `GET /auth/v1/admin/users/<uid>` is 404; the deleted client's `shareList` now fails (`not_authenticated` or `profile_not_found`); a second fresh user sharing the same title gets the `-2` slug; `deleteMyAccount` on a signed-out client throws
- [ ] **Step 2: Run the tests.** `pnpm db:reset </dev/null && pnpm db:test`; `node --test scripts/account-deletion.test.mjs`; `pnpm --filter @finalmeal/api test`; `pnpm db:stop && pnpm db:start && pnpm env:local && pnpm --filter @finalmeal/api test:integration -- account`. Expected: FAIL.
- [ ] **Step 3: Implement**, regenerate the types, add the doc and spec lines.
- [ ] **Step 4: Run the tests again** and `pnpm lint && pnpm typecheck`. Expected: PASS. `pnpm db:reset </dev/null` afterwards.
- [ ] **Step 5: Commit.** `Delete an account for good after a fresh code, with its files, and retire its links`

### Task 7: Download my data (database + API)

**Files:**
- Create: migration `supabase/migrations/20261207150000_data_export.sql`, `supabase/tests/database/data_export.test.sql`, `packages/api/src/export.ts` (+ `export.test.ts`), `packages/api/src/export.integration.test.ts`
- Modify: `packages/api/src/errors.ts`, `friendly.ts` (+ tests), `index.ts`, `database.types.ts`, `docs/ops/supabase.md` (a "Data export" section listing every key), the spec §1.1 (what the download holds)

**Interfaces:**
- **SQL:**
  - `public.data_exports (id uuid pk, user_id uuid references profiles on delete cascade, created_at timestamptz)`, no client access
  - `public.export_my_data() returns jsonb` (`authenticated`, volatile): `not_authenticated`, `profile_not_found`; `export_limit` after 5 in 24 hours; logs a row; returns `{ format: 'final-meal-export', version: 1, exported_at, profile: { username, display_name, bio, avatar_path, home_city, show_home_city, visibility, created_at }, picks: [{ tier, slot, dish, original_dish_name, place: { name, address, area, city, region, country }, note, tags: [{ kind, name }], photo_path, created_at, updated_at }], personal_tags: [name], followers: [{ username, status, since }], following: [{ username, status, since }], saves: [{ dish, place, saved_at }], shared_lists: [{ title, slug, note, filter, is_active, created_at }], blocked: [{ username, since }], notification_settings: { push_dethroned, push_new_followers, push_saves, push_friends_finals }, reports_filed: [{ target_type, reason, details, status, created_at }], custom_spots_added: [{ name, address, city, created_at }], devices: [{ platform, result, checked_at }] }`. Picks in `sortPicks` order; every array sorted by date. Never: trust level, trust events, reports about the person, other people's personal tags or notes, ids.
- **API (`export.ts`):** `interface FinalMealExport` (the shape above, with `avatar_url`, `photo_url` and `link` added); `exportMyData(client, linkOrigin: string): Promise<FinalMealExport>` (POST rpc; turns `avatar_path` / `photo_path` into public URLs and each list's slug into `listUrl(linkOrigin, slug)`); `exportFileName(username: string, now: Date): string` → `final-meal-josiehamilton-2026-12-07.json`. `FriendlyCode` gains `export_limit`.

- [ ] **Step 1: Write the failing tests.**
  - **`data_export.test.sql`** as Josie: `version = 1`; 17 picks, the first Pork Gyro (`final`, slot 1, place `Skewers`); a pick with `late-night` among its tags; `personal_tags` has Josie's four; `following` has `mikebrennan` (`active`) and `priyashah` (`requested`); `shared_lists` has 4 including the inactive one; `profile.bio` is set; no key `trust_level` anywhere (`jsonb_path_exists` on `$.**.trust_level` is false); as Mike, the export has none of Josie's personal tags; the 6th call in 24 hours raises `export_limit`; `anon` cannot execute it
  - **Unit:** `exportMyData` adds `photo_url`, `avatar_url` and `link` (`http://localhost:3000/l/josies-vancouver` with that origin); `exportFileName` pads month and day
  - **Integration:** a fresh user with one pick and a list gets `picks.length === 1` and a working `link`; a signed-out client throws
- [ ] **Step 2: Run the tests.** As Task 2 (`-- export`). Expected: FAIL.
- [ ] **Step 3: Implement**, regenerate the types, add the doc and spec lines.
- [ ] **Step 4: Run the tests again** and `pnpm lint && pnpm typecheck`. Expected: PASS. `pnpm db:reset </dev/null` afterwards.
- [ ] **Step 5: Commit.** `Export everything a person has added as one JSON file`

### Task 8: Report and block in the app (profiles, picks, spots, lists)

**Files:**
- Create: in `apps/mobile/src/components/`: `OptionsSheet.tsx`, `ReportSheet.tsx` (+ tests); `apps/mobile/src/state/report.ts` (`useReport`, + test); `apps/mobile/src/state/block.ts` (`useBlock`, + test); `apps/mobile/src/screens/report-block.test.tsx`
- Modify: `apps/mobile/app/(app)/u/[id].tsx` (header `More options`), `apps/mobile/app/(app)/pick/[id].tsx` and `apps/mobile/src/components/OtherPickView.tsx` (header `More options` on other people's picks), `apps/mobile/app/(app)/l/[slug].tsx` (header `More options` for non-owners), `apps/mobile/src/components/Icon.tsx` (icons `flag`, `block` from the Privacy board), `apps/mobile/src/screens/other-profile.test.tsx`, `pick-detail.test.tsx`, `shared-list.test.tsx`

**Interfaces and copy** (boards OtherProfile for the button; no board for the menu or sheet, Decision 13):
- **Consumes:** `REPORT_REASONS`, `REPORT_DETAILS_MAX`, `reportTitle` (Task 4); `reportContent`, `blockUser` (Tasks 2, 4); `friendlyMessage`.
- **Produces:** `OptionsSheet`, `ReportSheet`, `useBlock` (Task 9's Blocked accounts reuses `useBlock().unblock`).
- **`OptionsSheet({ visible, title?, options: Array<{ label: string; icon: IconName; danger?: boolean; onPress(): void }>, onClose })`:** a bottom sheet over the `scrim` (the DiscoverFilters sheet's container: `ash`, top radius 28, `lineStrong` top border, the 40×5 handle), rows in the `SettingsRow` style (54 px, 15 px semibold, `line` dividers), danger rows in `danger`, then `Cancel` (ghost). Back and a backdrop tap close it.
- **`More options` button:** 44 px round, the `more` icon in `bone`, aria `More options`, at the header's right (as the OtherProfile board).
  - other profile: `Report @alli` (flag icon) and `Block @alli` (block icon, danger); a blocked-by-me state never shows (the profile is gone)
  - someone else's pick: `Report this pick`; plus `Report this spot` when the place is `source = 'custom'`; plus `Block @alli`
  - someone else's shared list: `Report this list` and `Block @alli`
  - your own profile, pick or list: no button
- **`ReportSheet({ target: { type: ReportTarget; id: string; ownerUsername?: string; ownerId?: string }, onClose })`:**
  - title `reportTitle(type, ownerUsername)` (Newsreader italic 300, 28 px); sub `Reports are private. Nobody is told who sent them.` (14 px `smoke`)
  - the six reasons as radio rows (aria role `radio`; selected: `emberWash` fill and an `emberGlow` check)
  - `Add details (optional)` multiline field, max `REPORT_DETAILS_MAX`, with a `n/500` counter after 400
  - `Send report` (ember; disabled until a reason is chosen, and while sending); errors under it in friendly copy (`report_limit`, `report_target_unavailable`, network)
  - after sending: `Thanks for telling us.` (Newsreader italic 300, 28) / `We’ll take a look. You can also block @alli so you never see each other.` (only when there is an owner), `Block @alli` (ghost, danger text) and `Done` (ember)
- **Block confirm** (`useBlock().confirmBlock(person)`): `Alert` `Block @alli?` / `You won’t see each other’s profiles, picks or lists, and any follows between you end. They won’t be told.` / `Cancel`, `Block` (destructive). After blocking: leave the screen (`router.back()`, or Feed when there is no history); the screens behind reload on focus as they already do.
- **Unblock confirm** (`useBlock().confirmUnblock(person)`, for Task 9): `Unblock @alli?` / `They’ll be able to find you and follow you again. Old follows don’t come back.` / `Cancel`, `Unblock`.

- [ ] **Step 1: Write the failing tests:**
  - Ari's profile has `More options`; it opens `Report @arimitchell` and `Block @arimitchell`; your own profile (You) has no `More options`
  - `Report @arimitchell` opens the sheet; `Send report` is disabled until `Spam or fake` is chosen; sending calls `reportContent({ targetType: 'profile', targetId, reason: 'spam', details: null })` once even on a double tap, then shows `Thanks for telling us.`; `report_limit` shows `You’ve sent a lot of reports today. Try again tomorrow.`
  - a custom spot pick offers `Report this spot` (target `place`, the place id); an Overture place doesn't
  - Josie's list viewed by Mike offers `Report this list` (target `list`, the list id); Josie's own list has no `More options`
  - `Block @arimitchell` shows the alert with the exact copy; `Block` calls `blockUser` and goes back; a failure shows the friendly copy and stays
  - the done step's `Block @arimitchell` runs the same confirm
- [ ] **Step 2: Run the tests.** `pnpm --filter @finalmeal/mobile test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the checks.** `pnpm --filter @finalmeal/mobile test && pnpm lint && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `Report and block from profiles, picks, spots and shared lists`

### Task 9: Privacy & safety: Blocked accounts, Download my data, Delete account (app)

**Files:**
- Create: `apps/mobile/app/(app)/settings/blocked.tsx`, `apps/mobile/app/(app)/settings/delete-account.tsx`, `apps/mobile/src/lib/export-file.ts` (+ test), `apps/mobile/src/screens/blocked.test.tsx`, `apps/mobile/src/screens/delete-account.test.tsx`
- Modify: `apps/mobile/package.json` (via `expo install expo-sharing`), `apps/mobile/jest.setup.js` (mock `expo-sharing` and the `expo-file-system` `File` API), `apps/mobile/app/(app)/settings/privacy.tsx`, `apps/mobile/src/screens/privacy.test.tsx`, `apps/mobile/src/components/Icon.tsx` (`download`, `trash` from the Privacy board), `docs/known-gaps.md` (remove "the Safety and Your data sections of Settings" from Hidden until their phase)

**Interfaces and copy** (board Privacy; Followers for row style; no board for Blocked accounts or Delete account):
- **Consumes:** `getBlockedAccounts` (Task 2), `useBlock` (Task 8), `exportMyData`, `exportFileName` (Task 7), `deleteMyAccount` (Task 6), `sendEmailCode`, `verifyEmailCode`, `signOut`, `appLinkOrigin()`, `CodeInput`.
- **Privacy & safety** (after `Show my home city`, as on the board):
  - section `Safety`: `Blocked accounts` (block icon) with the count (14 px `smoke`) and a chevron, opening `/settings/blocked`; the count reloads on focus; while loading or on failure no count shows. `Muted words` is not shown.
  - section `Your data`: `Download my data` (download icon, chevron) and `Delete account` (trash icon, `danger`, no chevron) opening `/settings/delete-account`
  - Download: the row's value reads `Preparing…` and the row is disabled; `exportMyData(client, appLinkOrigin())`, then `saveAndShareExport(data, fileName)`; failures show the friendly copy under the section (`export_limit` included)
- **`export-file.ts`:** `saveAndShareExport(data: FinalMealExport, fileName: string): Promise<void>` — writes pretty JSON (2-space) to `new File(Paths.cache, fileName)`, then `Sharing.shareAsync(uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Your Final Meal data' })`
- **Blocked accounts (`/settings/blocked`):** `ScreenHeader` `Blocked accounts`; rows in the Followers board style (`PersonRow`: avatar, name, `@username`) with an `Unblock` 36 px ghost pill (`useBlock().confirmUnblock`, then the row leaves the list); empty: `You haven’t blocked anyone.` (Newsreader italic 300, 24) / `Blocked people can’t see your profile, picks or lists, and you won’t see theirs.` (14 px `smoke`); load failure: friendly copy and `Try again`
- **Delete account (`/settings/delete-account`):**
  - `ScreenHeader` `Delete account`
  - `Delete your Final Meal?` (Newsreader italic 300, 34) and `This deletes your profile, your five, your Honorable Mentions, photos, saves, follows and shared links for good. Links you’ve shared stop working. It can’t be undone.` (15 px `smoke`)
  - `Download my data first` (14 px bold `emberGlow`) runs the same download
  - `Email me a code` (ember) sends a code to the session's email, then shows `Enter the 6-digit code we sent to <email>.` with `CodeInput`, `Resend code` after 30 s, and `Delete my account` (a full-width button in `danger`)
  - `Delete my account`: `verifyEmailCode`, then `Alert` `Delete your account for good?` / `Cancel`, `Delete` (destructive); `Delete` calls `deleteMyAccount` once (a ref guard, as R17), then `signOut(client, 'local')` and `Alert` `Your account is deleted.`; the sign-in gate shows Welcome
  - `reauth_required` returns to the `Email me a code` step with `For your safety, enter a new code first.`; other failures show the friendly copy and stay
  - Back is disabled while deleting

- [ ] **Step 1: Write the failing tests:**
  - Privacy shows `Safety`, `Blocked accounts` with `1` when `getBlockedAccounts` returns one, `Your data`, `Download my data`, `Delete account`; never `Muted words`
  - Download: `exportMyData` is called with the link origin, the file is written as `final-meal-josiehamilton-<date>.json` and `shareAsync` gets its uri; the row reads `Preparing…` meanwhile; `export_limit` shows its copy
  - Blocked accounts lists Ari; `Unblock` shows the exact alert; confirming calls `unblockUser` and the row disappears; with none, `You haven’t blocked anyone.`
  - Delete account: the copy; `Email me a code` calls `sendEmailCode` with the session email; a 6-digit code and `Delete my account` call `verifyEmailCode`, then the alert; `Delete` calls `deleteMyAccount` exactly once on a double tap (deferred promise, both presses inside one `act`), then `signOut` with `'local'`; `reauth_required` shows `For your safety, enter a new code first.` on the first step; a wrong code shows `That code didn’t work. Check it and try again.` and deletes nothing
- [ ] **Step 2: Run the tests.** `pnpm --filter @finalmeal/mobile test`. Expected: FAIL.
- [ ] **Step 3: Implement** (install `expo-sharing` with `expo install`).
- [ ] **Step 4: Run the checks.** `pnpm --filter @finalmeal/mobile test && pnpm lint && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `Add Blocked accounts, Download my data and Delete account to Privacy & safety`

### Task 10: Attestation after sign-in and Phase 7 polish (app)

**Files:**
- Create: `apps/mobile/src/lib/attestation.ts` (+ test)
- Modify: `apps/mobile/src/providers/SessionProvider.tsx` (+ its test), `apps/mobile/app/(app)/(tabs)/discover.tsx` and `apps/mobile/src/screens/discover.test.tsx` (profile error state), `apps/mobile/src/state/promote-with-draft.ts` (+ test) and the Add screen that shows its result, `docs/known-gaps.md` (remove the Discover polish item and the "Make it a Final Meal instead" item)

**Interfaces and copy:**
- **`attestation.ts`:** `attestOncePerLaunch(client: FinalMealClient, userId: string): void` — at most one call per user per app launch (a module-level `Set`); calls `attestDevice(client, Platform.OS)` for `ios` / `android` only (never on web) with `token: null` (Expo Go has no App Attest; Phase 8 passes a real token); swallows every error. `SessionProvider` calls it once a session with an **onboarded** profile has loaded.
- **Discover:** when the session has `error` (a failed profile load) and no profile, the sheet shows the friendly `error` copy and `Try again` (calls `refreshProfile`), never `Set your home city to start the map there.`
- **Promote with draft:** when the promotion succeeds but merging the tags and note fails, the screen still closes as saved and shows `Saved as a Final Meal, but your tags and note didn’t save. Edit the pick to add them.` (the same notice slot the photo notice uses).

- [ ] **Step 1: Write the failing tests:** `attestOncePerLaunch` calls `attestDevice` once for two calls with the same user, again for a new user, never with `Platform.OS = 'web'`, and a rejection is swallowed; SessionProvider calls it after an onboarded profile loads and not for a profile still onboarding; Discover with a session error shows `Can’t reach the kitchen right now.` and `Try again` (which calls `refreshProfile`), not the home-city prompt; the promote second-call failure shows the new notice.
- [ ] **Step 2: Run the tests.** `pnpm --filter @finalmeal/mobile test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the checks.** `pnpm --filter @finalmeal/mobile test && pnpm lint && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `Check the device after sign-in, and fix the Discover error state and the promote notice`

### Task 11: Report this list on the web

**Files:**
- Create: `apps/web/src/components/list/ReportDialog.tsx` (+ `.module.css`, + test), `apps/web/e2e/report.spec.ts`
- Modify: `apps/web/src/components/list/ListFooter.tsx` (+ css), `ListBody.tsx` (wires the dialog and the signed-out sheet), `SignupSheet.tsx` (a `report` heading), `apps/web/src/lib/pending-action.ts` (+ test), `apps/web/src/app/join/JoinFlow.tsx` (returns with `report=1`)

**Interfaces and copy** (board WebDesktop footer; the dialog has no board):
- **Consumes:** `REPORT_REASONS`, `REPORT_DETAILS_MAX`, `reportTitle` (Task 4), `reportContent`, `browserClient`, `useWebSession`.
- **Footer:** `© Final Meal`, the places credit, then `Report this list` (13 px `smoke`, a button styled as the board's footer link), hidden for the list's owner.
- **`pending-action.ts`:** `PendingAction` gains `{ kind: 'report' }` (`encodeAction` → `report`); `runPendingAction` returns `'none'` for it; after joining, `/join` returns to `<next>?joined=<result>&report=1`.
- **Signed out:** `Report this list` opens `SignupSheet` with the heading `Log in to report this list.` and action `report`. Signed in (or arriving with `report=1`, which is then removed from the URL): `ReportDialog`.
- **`ReportDialog`** (a dialog like `SignupSheet`: `scrim` backdrop, focus trapped, `Escape`, the backdrop and Close dismiss it): the same title, sub, reasons (radio inputs), details field and `Send report` as the app's sheet; done: `Thanks for telling us.` / `We’ll take a look.` and `Done` (no Block on the web)

- [ ] **Step 1: Write the failing tests.**
  - **Unit:** `encodeAction({ kind: 'report' }) === 'report'` and `parseAction('report')` round-trips; `ReportDialog` disables `Send report` until a reason is chosen and calls `reportContent` with `targetType: 'list'`
  - **e2e (`report.spec.ts`):** signed out on `/l/josies-vancouver`, the footer's `Report this list` opens `Log in to report this list.`; a fresh account joins from it, lands back on the list with the dialog open, picks `Spam or fake`, sends, sees `Thanks for telling us.`, and the report exists (`POST /rest/v1/rpc/mod_list_reports` with `serviceRoleKey()` from `packages/api/src/test-support/env.ts` (as `support/accounts.ts` already imports test helpers) shows `Josie’s Vancouver`); the owner (signed in as a fresh owner of a fresh list) sees no `Report this list`
- [ ] **Step 2: Run the tests.** `pnpm --filter @finalmeal/web test && pnpm --filter @finalmeal/web test:e2e -- report`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the checks.** The same commands, the Phase 6 e2e suites again, `pnpm --filter @finalmeal/web build && pnpm lint && pnpm typecheck`. `pnpm db:reset </dev/null` afterwards.
- [ ] **Step 5: Commit.** `Report a shared list from the web, signing in first when needed`

### Task 12: Device checklist, docs, canvas, CI

The Mac is often busy, so the device steps may be deferred. If so, mark them "pending an idle Mac" in the ledger and in README's device checklist, and say so in the report. Everything else in this task still happens.

- [ ] **Step 1: iPhone 17 run** (may be deferred). `pnpm db:reset </dev/null && pnpm env:local`, `pnpm dev`. Screenshot every step.
  1. **Trusted-only counts** (spec §11's "Josie can try"): sign in as Josie; open her Pork Gyro: `On 2 Final Meals` (Josie and Ari). Sign out; sign in as Sam (`samokafor@example.com`, code from Mailpit; the device check passes silently). Add Pork Gyro at Skewers as a Final Meal: its pick detail still says `On 2 Final Meals` and Discover's Skewers card doesn't move (Sam is new). In Edit profile add a bio: Sam is now trusted (`pnpm mod -- whois @samokafor` shows `trusted` and a `rule` event); reopen the pick: `On 3 Final Meals`, and Discover's card counts move. Run `pnpm mod -- flag @samokafor`: back to 2 everywhere. `pnpm mod -- unflag @samokafor`: 3 again.
  2. As Josie, open Ari's profile → `More options` → `Report @arimitchell` → `Spam or fake` → `Send report` → `Thanks for telling us.`; `pnpm mod -- reports` lists it.
  3. Ari's profile → `Block @arimitchell` → `Block`: back to the previous screen; Search `ari` finds nothing; Settings → Privacy & safety → `Blocked accounts 1` → `Unblock`.
  4. Privacy & safety → `Download my data`: the share sheet offers the JSON file; save it to Files and open it.
  5. Sign up a throwaway account in the simulator, add a pick with a photo, then Delete account: code from Mailpit → `Delete my account` → `Delete` → `Your account is deleted.` → Welcome.
  6. In Safari, `http://localhost:3000/l/josies-vancouver`: `Report this list` opens the sign-up sheet `Log in to report this list.`
- [ ] **Step 2: Pixel_10 run** (may be deferred). Repeat 2, 3, 4 (the Android share sheet) and 5.
- [ ] **Step 3: Run every local check.** `pnpm db:test`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`, `pnpm lint`, `pnpm typecheck`, `pnpm --filter @finalmeal/web build`, then `pnpm db:reset </dev/null`.
- [ ] **Step 4: Canvas boards** (only if Josie chose it in Decision 13; otherwise skip and leave the row in the needs list). Following `CLAUDE.md` "Updating the canvas", add draft boards `MoreOptions`, `Report`, `Blocked`, `DeleteAccount` and `WebReport` in the Settings & account and web sections, matching what was built, and update the Privacy board (no `Muted words`; the newer visibility copy, needs row 11). Check for a newer canvas version first.
- [ ] **Step 5: Update the docs.**
  - README: "Try trust levels" (the Sam walk-through above), "Moderation" (`pnpm mod` commands), the Phase 7 device checklist (pending an idle Mac where deferred).
  - `CLAUDE.md` status: Phase 7 built on its branch.
  - `docs/known-gaps.md`: confirm each Task's removals; the Phase 8 additions from Task 6; under Phase 8: "Real device attestation (App Attest, Play Integrity) on development builds; set `ATTESTATION_VERIFIER`", "Phone step-up verification for flagged accounts once an SMS provider is chosen", "Make `dish_stats` materialised and precompute Discover counts before launch", "Strip EXIF server-side with Storage image transforms", "Onboarding resume from a stored step"; under Later: "An admin dashboard for reports (today `pnpm mod`)", "Owner self-disclosure", "Muted words".
  - `docs/needs-from-josie.md`: row 39 moves to Decisions answered or stays with the Phase 7 default; add each Decision below as one row with its default; add under Accounts "SMS provider for phone checks (later; only if flagged accounts need a way back)".
  - Copy the ledger's rulings to `docs/build-log/phase-7.md`.
  - Commit `Phase 7: device checklist, status, known gaps and open decisions`.
- [ ] **Step 6: Push and check CI.** Push `phase-7-trust-safety` and confirm CI is green (give the URL). Don't merge.

## Phase 7 done means

On the iPhone 17 and Pixel 10 (or with the device run marked pending an idle Mac), a person can:
- watch a new account's picks start counting the moment it becomes trusted, and stop when it is flagged
- report a person, a pick, a spot or a list, and block or unblock someone
- download their data as a file, and delete their account for good after entering a fresh code

and anyone can report a shared list on the web. Private accounts and blocks hold even for someone reading the database directly, moderation runs from `pnpm mod`, every Phase 7 known gap is closed or deferred with a reason, and all tests and CI are green.

## Decisions for Josie

Each has a default that this plan builds. Change any of them and Claude updates the app.

1. **Private accounts' shared links (still open from Phase 6, needs list row 39).** The spec says both that a private person's shared lists show their name to anyone with the link and that going private "updates the list". Default, unchanged from Phase 6: a link works for anyone who has it; private accounts' lists never show in Search, their rows don't open picks for people they haven't approved, and their new links get a random ending. Links made while the account was public keep their address after it goes private, so links already sent keep working. Alternative: going private turns off older links for everyone except approved followers.
2. **What a flagged account looks like to others.** Default: never counted, not on the map, not in Search (people or lists), not suggested, and its follows, follow requests and saves don't notify or push anyone; people who already follow it still see it in their feed, on its profile and in pick detail, and its shared links still open. Alternative: hide it from its followers too (as Discover already does).
3. **When an account is flagged automatically.** Default: when 3 different trusted people have open reports against it (its profile, picks or lists) from the last 30 days. Reports from brand-new accounts don't count, so a group of fresh accounts can't gang up. You or Claude review with `pnpm mod` and can unflag.
4. **Phone check for flagged accounts.** The spec allows asking flagged accounts to verify a phone number. Default: not built yet; it needs an SMS service (Twilio or similar, a monthly cost). Until then flagged people aren't told and are cleared by hand.
5. **Earning trust.** Exactly the spec's rule (3 days old, a photo or bio, 2 picks at 2 places, a passed device check, not flagged), checked whenever someone adds a pick, edits their photo or bio, or passes the device check, and every hour. Once trusted, people stay trusted unless flagged (removing picks later doesn't undo it). People who joined on the web become trusted once they use the app. Locally the device check always passes; real checks arrive with the test builds (Phase 8).
6. **Reporting.** Reasons: `Spam or fake`, `Offensive or hateful`, `Harassment or bullying`, `Someone’s private information`, `Owner or staff, not disclosed`, `Something else`, with optional details. Report sits in a `More options` (⋯) menu on other people's profiles, picks and shared lists; a pick at a custom spot also offers `Report this spot`; the web has `Report this list` in the footer (signing in first). Up to 20 reports a day. Nobody is told who reported them.
7. **Blocking.** Blocking ends every follow between the two of you (both ways), the other person isn't told, and unblocking doesn't bring follows back. Block is in the profile's ⋯ menu, on a pick's ⋯ menu and after sending a report; Blocked accounts in Privacy & safety lists them with Unblock.
8. **Muted words** is on the Privacy board but not in the spec. Default: not built and hidden. Say if you want it, and what it should hide (dish names? notes?).
9. **Deleting an account.** Default: immediate and permanent, confirmed with a fresh email code. Deleted: profile, picks, photos, tags, follows, saves, blocks, shared lists, activity and notifications. Kept without your name: reports you filed and spots you added (other people may have picks there). Your list links stop working (`This list isn’t available.`) and their addresses are never reused. Alternative: a 30-day grace period where signing in again cancels it.
10. **Download my data.** Default: one file (JSON, readable by other apps) saved or sent from your phone's share sheet: your profile, picks with notes and tags, follows, saves, shared lists, blocks, notification settings, reports you filed and spots you added. Photos are links, not files (a zip of photos can come later). Not included: your trust status and reports about you. Up to 5 downloads a day. It works the same in production, with no email needed.
11. **Owner disclosure.** The spec lists it under authenticity but there's no screen. Default: for now people can report `Owner or staff, not disclosed`; a "I own or work at a restaurant" setting comes later if you want it.
12. **Limits** (each shows friendly copy): 20 reports a day; 50 new dishes a day (picking existing dishes never counts); 10 tags from the list and 10 of your own per pick; 3 profile-photo files and 1,000 dish photos per person; 5 data downloads a day; follow requests and Save all notify the same person at most once a day.
13. **Screens with no board:** the ⋯ menu, the Report sheet, Blocked accounts, Delete account and the web report dialog. Default: Claude builds them in the existing style (the Discover Filters sheet, Settings rows, the Followers list), then adds matching draft boards to the canvas so it stays the source of truth; you can restyle them any time. Alternative: you design them first.
14. **Counts stay live.** The spec says counts are refreshed in batches; today they're computed on every view, which is accurate and fast enough until launch. Default: keep them live through Phase 7 (so you see them change at once) and switch to batches before launch (Phase 8).
15. **Moderation tool.** No admin dashboard in the MVP (spec). Default: Claude runs `pnpm mod` to list reports, resolve them, flag or unflag people and turn off a list. Nobody is emailed about new reports until Phase 8.
16. **New copy** (not on the canvas): `More options`, `Report @alli`, `Report this pick`, `Report this spot`, `Report this list`, `Block @alli`, `Reports are private. Nobody is told who sent them.`, the six reasons, `Add details (optional)`, `Send report`, `Thanks for telling us.`, `We’ll take a look. You can also block @alli so you never see each other.`, `Block @alli?` / `You won’t see each other’s profiles, picks or lists, and any follows between you end. They won’t be told.`, `Unblock @alli?` / `They’ll be able to find you and follow you again. Old follows don’t come back.`, `You haven’t blocked anyone.` / `Blocked people can’t see your profile, picks or lists, and you won’t see theirs.`, `Preparing…`, `Delete your Final Meal?` and its paragraph, `Download my data first`, `Email me a code`, `Delete my account`, `Delete your account for good?`, `Your account is deleted.`, `For your safety, enter a new code first.`, `Log in to report this list.`, `Saved as a Final Meal, but your tags and note didn’t save. Edit the pick to add them.`, and the limit messages in decision 12 (`You’ve sent a lot of reports today. Try again tomorrow.`, `You’ve added a lot of dishes today. Try again tomorrow.`, `Up to 10 tags from the list and 10 of your own.`, `You’ve downloaded your data a few times today. Try again tomorrow.`, `That isn’t available any more.`).
17. **Phase 8 store rule.** Google Play requires a web page where people can ask to delete their account. Default: built in Phase 8 with the store listing (listed in known gaps).
