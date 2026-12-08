# Phase 8: Tester-ready Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Model rule (Josie):** Sonnet 5.5 subagents implement; Opus 5.5 plans and reviews. Without the plugin, follow `CLAUDE.md` "How we build". **Approved by Josie on 2026-12-08 with every Decision at its default.** Keep the ledger in `.superpowers/sdd/2026-12-08-phase-8-launch/progress.md`.

**Goal:** Final Meal runs in the cloud and installs on real phones. That means:
- a production backend, and the web pages at finalmeal.app
- Apple and Google sign-in
- real pushes
- real device checks, so trust works
- crash reports, plus the legal and help pages
- TestFlight and Android internal-testing builds on which every MVP flow works (spec §1, "MVP success")

**Two parts.** Part A can be built now. Part B needs Josie's accounts.
- **Part A (Tasks 1–13): code, built and tested in a cloud session now, with no accounts.**
  - Branch `phase-8a-launch-ready` from `main`. It gets the usual reviews, a whole-branch review and Josie's OK to merge.
  - Everything that needs an account is switched off until its key or ID exists. Without a key or ID, the app and web behave exactly as they do today.
- **Part B (Tasks 14–18): going live, done with Josie as each account exists.**
  - Branch `phase-8b-go-live` from `main` once Part A is merged.
  - It is mostly console and command-line work. Every value goes into code or a runbook, never into chat.
  - The consoles change often, so Claude re-reads each service's current documentation at that step.

**Architecture:**
- **Development builds replace Expo Go.**
  - The app gains native modules: the MapLibre native map, `@expo/app-integrity`, Apple and Google sign-in, Sentry and `expo-dev-client`.
  - On the Mac, `expo run:ios` / `expo run:android` build them with no account; EAS cloud builds follow in Part B.
  - Native folders are generated and never committed (Continuous Native Generation).
- **One set of app IDs.** `packages/core` `APP_IDS` holds the bundle ID and package name. They feed the app config, the web's `.well-known` files and the device-check secrets.
- **Real device checks.**
  - The app asks the database for a one-time challenge.
  - On iPhone it attests a new App Attest key over that challenge. On Android it asks Play Integrity for a verdict bound to the challenge.
  - `attest-device` verifies the result:
    - **App Attest:** Apple's certificate chain, the nonce, the app ID and the key.
    - **Play Integrity:** Google decodes the token through a service account, then the function checks the package name, the challenge and that the verdict is recent, Play-recognised and on a genuine device.
  - A `passed` check is never repeated for that account on that phone.
- **Real pushes.**
  - The `expo` sender posts to Expo's push service in batches of 100 and keeps each ticket.
  - A later run reads the receipts and forgets phones Expo says are gone.
  - `pg_cron` with `pg_net` calls `push-dispatch` every minute, `geocode-places` every 5 minutes and a cleanup once a day. They read the project URL and service key from Supabase Vault, set once per environment with `pnpm schedules`.
  - The schedules are off on a local stack unless turned on, so tests never race them.
- **Sign-in.**
  - **App:** Apple (iPhone) and Google (iPhone, Android) open the phone's own sign-in sheet, then call `signInWithIdToken`.
  - **Web:** the sign-up sheet uses Supabase OAuth (PKCE) through a new `/auth/callback` route.
  - **Hidden until set up:** each button shows only when its provider is configured.
- **Crash reports.**
  - Sentry in the app and on the web. It is off without a DSN and errors-only (no performance tracing).
  - One scrubber in `packages/core` removes emails, user details and request bodies before anything leaves the device.
- **Offline viewing (spec §5.6).** The last-seen first feed page, your profile and picks, and the last 5 shared lists you opened are cached per person. They are shown with a banner when a load fails for lack of a connection.
- **Legal and help.**
  - `/privacy`, `/terms`, `/help` and `/delete-account` on finalmeal.app.
  - The app opens them in an in-app browser.
  - A new About screen carries the version and the data credits.

**Tech Stack:** The Phase 1–7 stack, plus:
- **App:** add every package with `pnpm --filter @finalmeal/mobile exec expo install <pkg>`, which picks the SDK 58 versions: `expo-dev-client` (~58.0.22), `@expo/app-integrity` (~58.0.2), `expo-apple-authentication` (~58.0.3), `expo-crypto` (~58.0.9), `expo-web-browser` (~58.1.0), `@react-native-google-signin/google-signin` (^17.0.0, the free package), `@maplibre/maplibre-react-native` (^11.5.2), `@sentry/react-native` (^8.38.0).
- **Web:** `@sentry/nextjs` (^11.24.0, supports Next 16).
- **Edge Functions:**
  - `@peculiar/x509` (3.1.0) and `cbor-x` (1.6.9), only for the App Attest verifier, through an import map (`npm:` specifiers).
  - The same versions go in the root `devDependencies` so the `node --test` scripts resolve the same bare names.
- **Database:** `pg_net` and `supabase_vault` (both ship in the Supabase Postgres image; enable them in a migration).

**Spec:** `docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md`, sections:
- 1 (MVP success; scope: Apple/Google sign-in, push, settings and report)
- 2 (Sign-in; Authenticity: device attestation)
- 3 (Edge Functions: attestation, push)
- 4 (`device_attestations`, `push_tokens`)
- 5.1 (sign-up; attestation after sign-in)
- 5.6 (offline cache; Sentry)
- 6 (attribution; monthly refresh)
- 7 (native MapLibre with development builds)
- 8 (verifier dev flag)
- 9 (cloud path and costs)
- 10 (Maestro)
- 11 (Phase 8: tester-ready)
- 12 (accounts)

## What exists today and what Phase 8 adds

| Area | Already built (Phases 1–7) | Phase 8 adds |
|---|---|---|
| App runtime | Expo Go; WebView map with maplibre-gl from jsDelivr | development builds, `eas.json`, app IDs, Universal Links / App Links, the native map, Expo Go retired |
| Device check | `attest-device` with the `dev` / `none` verifiers; the app sends `token: null` once per launch | challenges, the App Attest and Play Integrity verifiers, the app's real token, `key_id` kept, one pass per account per phone |
| Push | queue, throttles, `push-dispatch` with the `log` sender, push off in the app until there is an Expo project ID | the `expo` sender, tickets and receipts, re-queue and retry, live-session tokens only, cleanup, schedules, the notifications plugin and an Android channel |
| Sign-in | email code only; Welcome shows `Continue with email` | Apple and Google in the app and on the web sign-up sheet; the Settings `Sign-in method` row |
| Errors | friendly copy; no crash reporting | Sentry in the app and on the web, scrubbed |
| Offline | friendly error with Try again | cached feed, profile, picks and shared lists, with a banner |
| Legal and help | hidden Settings rows; footer credits on the web | Privacy Policy, Terms, Help, the account-deletion page, About & credits |
| Production | runbook in `docs/ops/supabase.md`; nothing deployed | Part B: Supabase, Vercel, Resend, DNS, EAS, TestFlight, Play internal testing |

## Known gaps: closed or deferred

| Gap (`docs/known-gaps.md`, Phase 8 list) | Phase 8 |
|---|---|
| Real device attestation; set `ATTESTATION_VERIFIER`; `unsupported` rows on every launch | Closed: Tasks 4, 6 and 18 |
| Expo push sender; schedule `push-dispatch`; prune logs; rows stuck in `sending`; no retry for `failed` | Closed: Tasks 2 and 3 |
| Tokens of people with no live session | Closed: Task 3 |
| Push config: `extra.eas.projectId`, the `expo-notifications` plugin, an Android channel | Closed: Task 5 (the ID itself arrives in Task 14) |
| Schedule `geocode-places`; choose a production geocoder | Schedule closed in Task 3; the provider choice is still Josie's (needs row 32) and is set in Task 15 |
| Development builds instead of Expo Go; native MapLibre; bundled map; accessible pins; Manrope callouts | Closed: Tasks 5 and 7 |
| One recolour rule set for the app and web maps (Phase 6 leftover) | Closed: Task 7 |
| Universal Links / App Links with real IDs; signed-out list link returns to the list after sign-in | Closed: Task 5 (real Team ID and fingerprint in Tasks 14 and 16) |
| Apple / Google sign-in on the web sign-up sheet | Closed: Task 9 |
| List search scans every list | Closed: Task 1 (trigram index, 100-character cap) |
| Places dropped by a later Overture release stay searchable | Closed: Task 1 |
| Offline cache of the last-seen profile (spec 5.6) | Closed: Task 11 (feed, profile, picks, lists) |
| Mobile end-to-end with Maestro | Closed: Task 13 (flows), run on the Mac |
| Privacy Policy, Help and Terms rows; About with Overture and GeoNames credits; Google Play's deletion web page | Closed: Task 12 |
| Production config checklist; buckets; locale; cities import; `NEXT_PUBLIC_LINK_ORIGIN`; OG fonts traced; OpenFreeMap terms; wrong vs expired code copy | Part B: Tasks 15 and 16 |
| Places import in production | Part B, Task 15: Metro Vancouver only (Decision 5); the global import waits for public launch |
| Splash colour, KeyboardAvoider and keyboard easing checks on real devices | Task 13 device checklist |
| Final icon and splash art | Waits for Josie (needs row 10); placeholders ship to testers |
| `Open in app` trying the app; store buttons on the web; preview image CDN cache; deletion confirmation email; server-side EXIF stripping; stored onboarding step; materialised counts; phone step-up; monthly places refresh automation; over-the-air updates | Deferred to **public launch** (Decision 15), moved to a new known-gaps heading "Before public launch" |
| Anon whole-table pick count (`getFoundationStats`) at scale | Deferred to public launch (no public screen counts all picks yet) |

## Global Constraints

- **All Phase 1–7 constraints and `CLAUDE.md` rules apply.**
  - Use tokens only (the `no-raw-colours` tests cover new files); ember and ember glow are the only accents.
  - Supabase is codified:
    - add new migrations only, with timestamps after `20261207160000`
    - use `security definer` with `set search_path = ''`, and set execute grants exactly as stated
    - record every change in `docs/ops/supabase.md` in the same commit
  - Change the spec in the same commit as the code.
  - Use the pinned CLI through `pnpm exec supabase` and regenerate `database.types.ts`.
  - **Never commit `.env*` files, keys, service-account JSON, `.p8` files or signing files.**
  - Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- **Branches:** Part A on `phase-8a-launch-ready`. No merge into `main` without Josie's OK. Check CI after every push. Tasks run one at a time.
- **Account-gated features are switched off by default.** Each one turns on only when its value is set:
  - push (`EAS_PROJECT_ID` at build time)
  - Google sign-in (`GOOGLE_WEB_CLIENT_ID`, plus `GOOGLE_IOS_CLIENT_ID` on iPhone)
  - Apple sign-in in the app (an iPhone development build with the entitlement)
  - web OAuth (`NEXT_PUBLIC_AUTH_PROVIDERS`)
  - Sentry (`SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`)
  - real verifiers (their secrets)
  - schedules (Vault secrets)
  
  With nothing set, the app and web look and behave as on `main` today.
- **Expo Go is retired after Task 5.** Native modules may now be added, always with `expo install`.
  - The cloud cannot build iOS or Android binaries. Every native change is checked in the cloud with `expo prebuild --clean --no-install` (the CI job from Task 5) and Jest mocks, and on the Mac with development builds.
  - Device steps say "pending an idle Mac" when deferred.
- **No current location, ever.** Unchanged; the `no-location` scans cover new files. The native map never shows or asks for the user's location (`showUserLocation` off, no location permission prompts).
- **Secrets never leave the server.**
  - The Google service-account JSON, `EXPO_ACCESS_TOKEN` and the service key live only in Supabase secrets or Vault.
  - Logs never print tokens, keys, attestation objects or emails.
- **Spec §8 dev flag:** `dev` stays refused on a hosted project. `real` may run anywhere; without its per-platform secrets it falls back to `none` for that platform, with a one-time warning.
- **Errors (new codes):** each code is in `FriendlyCode` with its copy.
  - `sign_in_failed`: `That didn’t work. Try again, or use your email.` (Tasks 8 and 9)
  - `attest_limit` already exists, and challenges share it.
- **Copy:** quote canvas copy exactly, with typographic punctuation. Copy not on the canvas is pinned in its task and listed in Decision 16.

## Review Focus

1. **Replayed or borrowed device checks.** None of the following may ever produce `passed`:
   - a token from another app, an old challenge, a challenge used twice, or another person's challenge
   - a development (`appattestdevelop`) attestation on a production stack
   - a sideloaded Android build (`UNRECOGNIZED_VERSION`)
   - a device without genuine integrity
   
   Pinned in Task 4.
2. **Pushes to phones that are gone, and Expo outages.**
   - An uninstalled app (`DeviceNotRegistered` in a ticket or receipt) loses its token.
   - A person signed out everywhere gets nothing.
   - Expo answering 429/5xx means the row is retried, never duplicated, and given up after 3 attempts.
   - A dispatch that dies midway is picked up again after 10 minutes.
   
   Pinned in Tasks 2 and 3.
3. **Signing in with Apple or Google.**
   - Cancelling the sheet is silent.
   - An Apple account that hides its email still gets an account.
   - Apple returns the name only the first time, so the name step is prefilled then and blank later.
   - A provider whose email matches an email-code account signs into that account (Supabase links verified emails) rather than making a second one.
   - The web callback never redirects off-site.
   
   Pinned in Tasks 8 and 9.
4. **Offline and switching accounts.**
   - Opening the app with no connection shows the last feed, profile and lists with the banner.
   - The next person who signs in on the same phone never sees the previous person's cache.
   - Writes still show their retry.
   
   Pinned in Task 11.
5. **A build pointed at the wrong place.**
   - A preview or production build made with local URLs fails at config time.
   - Schedules never fire on a local stack during tests.
   - Crash reports carry no email, user name or request body.
   
   Pinned in Tasks 5, 3 and 10.

---

## Part A: launch-ready code (cloud session, no accounts)

### Task 1: Search and places hygiene (database + import script)

**Files:**
- **Create:** the migration `supabase/migrations/20261208090000_launch_hygiene.sql` and the test `supabase/tests/database/launch_hygiene.test.sql`.
- **Modify:**
  - `scripts/import-places.mjs` and `scripts/import-places.test.mjs`
  - `supabase/seed/places_vancouver.sql`, only if its generator now writes `last_seen_release`
  - `docs/ops/supabase.md` ("Shared lists", "Places")
  - `docs/known-gaps.md`
  - `packages/api/src/database.types.ts`

**Interfaces:**
- **SQL, list search:**
  - Store the normalised key that `search_shared_lists` compares today (`nk.k`) in a new column, `shared_lists.search_key text not null`. Keep it up to date with a `before insert or update` trigger that uses the same expression.
  - Index it with `create index shared_lists_search_key_trgm on public.shared_lists using gin (search_key extensions.gin_trgm_ops)`.
  - Rewrite `search_shared_lists(p_q text, p_limit integer default 20)` to filter on that column, so the index is usable. Keep the same signature, ranking and visibility rules.
  - Cut `p_q` to 100 characters (whole characters) before normalising.
- **SQL, places:**
  - Add `places.last_seen_release text`, nullable, for `source = 'overture'` rows.
  - Add `public.mark_missing_places_closed(p_release text, p_release_date date, p_xmin double precision, p_ymin double precision, p_xmax double precision, p_ymax double precision) returns integer`.
    - Execute goes to service_role only.
    - It sets `closed_at = p_release_date` on `overture` rows inside the box whose `last_seen_release` is null or different from `p_release` and whose `closed_at` is null.
    - It returns the count.
- **Script:** `import-places.mjs --upsert` writes `last_seen_release` on every row it keeps.
  - After a successful upsert of a release, it calls `mark_missing_places_closed` for the same box. `--all` uses the whole world box.
  - `--no-close-missing` skips that step.
  - It prints `<n> places no longer in Overture marked closed`.

- [ ] **Step 1: Write the failing tests.**
  - **pgTAP:**
    - Every existing `shared_lists_reads.test.sql` search case still passes, so the file is unchanged.
    - The index `shared_lists_search_key_trgm` exists.
    - `search_key` follows a title update.
    - A 101-character query returns the same rows as its first 100 characters.
    - `mark_missing_places_closed('2026-12-01.0', '2026-12-01', <Vancouver box>)` after setting `last_seen_release = '2026-12-01.0'` on all but two seeded `overture` places closes exactly those two and returns 2, and running it again returns 0.
    - Places outside the box and `custom` places are untouched.
    - `authenticated` and `anon` can't execute it.
    - `search_places` no longer finds a closed place, which is existing behaviour, so this is a regression line.
  - **Node:** `toPlace` output carries `last_seen_release` equal to the release.
    - The close-missing step is called with the release and box after an upsert, and is skipped with `--no-close-missing` and for fixture runs. Use a fake `sql`, as `moderation.test.mjs` does.
- [ ] **Step 2: Run them.** `pnpm db:reset </dev/null && pnpm db:test`; `node --test scripts/import-places.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the migration, script, docs and known-gaps removals. Regenerate the types.
- [ ] **Step 4: Run them again,** plus `pnpm --filter @finalmeal/api test:integration` (the list search suite). Expected: PASS. Then run `pnpm db:reset </dev/null`.
- [ ] **Step 5: Commit.** `Index list search and close places Overture dropped`

### Task 2: Real push delivery (Edge Function + database)

**Files:**
- **Create:** the migration `20261208100000_push_receipts.sql` and the tests `supabase/tests/database/push_receipts.test.sql`.
- **Modify:**
  - `supabase/functions/_shared/push-sender.ts` and its tests `scripts/push-sender.test.mjs`
  - `supabase/functions/push-dispatch/index.ts`, with the batch logic moved into a new `supabase/functions/_shared/push-batch.ts` (`runPushBatch(deps)`), tested from Node with a fake database like `geocode-batch.ts`
  - `docs/ops/supabase.md` ("Notifications and push", "Edge Functions", "Secrets")
  - `packages/api/src/database.types.ts`

**Interfaces:**
- **Sender** (replaces the `{ ok, failed }` shape):
  ```ts
  export type SendResult =
    | { ok: true; ticketId: string | null }
    | { ok: false; transient: boolean; tokenGone: boolean };
  export interface PushSender { name: string; send(messages: PushMessage[]): Promise<SendResult[]> } // same order and length
  export function expoSender(deps: { fetch: typeof fetch; accessToken?: string }): PushSender;
  export function senderFromEnv(env: { PUSH_SENDER?: string; EXPO_ACCESS_TOKEN?: string }, fetchImpl?: typeof fetch): PushSender;
  ```
  - `log` and `noop` return `{ ok: true, ticketId: null }` for each message.
  - The `expo` sender:
    - It POSTs chunks of at most 100 to `https://exp.host/--/api/v2/push/send` with `Accept` and `Content-Type: application/json`, plus `Authorization: Bearer <EXPO_ACCESS_TOKEN>` when set.
    - Each message is `{ to, title, body, data, sound: 'default', channelId: 'default' }`.
    - Map each `data[i]` back by index:
      - `status: 'ok'` → `{ ok: true, ticketId: id }`
      - `details.error === 'DeviceNotRegistered'` → `{ ok: false, transient: false, tokenGone: true }`
      - other errors → `{ ok: false, transient: false, tokenGone: false }`
    - An HTTP 429, a 5xx or a network error marks every message in that chunk `{ ok: false, transient: true, tokenGone: false }`.
    - It never logs tokens.
  - Unknown `PUSH_SENDER` values still fall back to `log` with a one-time warning.
- **Receipts:** `expoReceipts(deps).check(ticketIds: string[]): Promise<Record<string, 'ok' | 'gone' | 'error'>>`.
  - POST `https://exp.host/--/api/v2/push/getReceipts` with `{ ids }`, chunks of at most 1000.
  - A `DeviceNotRegistered` receipt is `gone`. A missing id isn't returned (it isn't ready yet).
- **SQL (service_role only; the tables have no client access):**
  - `push_tickets (id uuid pk default gen_random_uuid(), outbox_id uuid not null references push_outbox on delete cascade, expo_token text not null, ticket_id text not null unique, created_at timestamptz not null default now(), checked_at timestamptz)`
  - `record_push_tickets(p_rows jsonb)` takes an array of `{ outbox_id, expo_token, ticket_id }`.
  - `claim_push_receipts(p_limit integer default 1000) returns table (ticket_id text, expo_token text)`.
    - It returns unchecked tickets older than 15 minutes, oldest first, locked with `for update skip locked`.
    - It sets `checked_at = now()`.
  - `forget_push_tokens(p_tokens text[]) returns integer` deletes those `push_tokens` rows.
  - `finish_push_batch` accepts a new status `retry`.
    - It returns `sending` rows to `pending` when `attempts < 3`. Otherwise they become `failed`.
    - `sent` and `failed` behave as before.
- **`runPushBatch`, per outbox row, over its tokens' results:**
  - any `ok` → `sent`
  - otherwise any `transient` → `retry`
  - otherwise `failed` (including a row with no tokens)
  - It records the tickets of `ok` results and forgets `tokenGone` tokens.
  - Then it checks up to 1000 receipts and forgets the `gone` tokens.
  - The reply adds `retried`, `receiptsChecked` and `tokensForgotten`.

- [ ] **Step 1: Write the failing tests.**
  - **Node (`push-sender.test.mjs`)** uses a fake `fetch`:
    - 230 messages become chunks of 100, 100 and 30.
    - The access token header is present only when set.
    - The results map per index for ok, `DeviceNotRegistered`, `MessageTooBig` and a 503 chunk.
    - A thrown network error makes the chunk transient.
    - Receipts split 1500 ids into 1000 and 500, and map `DeviceNotRegistered` to `gone`.
    - `senderFromEnv({ PUSH_SENDER: 'expo' })` returns `expo`.
  - **Node (new `push-batch.test.mjs`)** uses a fake database:
    - two tokens, one ok and one gone → row `sent`, one ticket recorded, one token forgotten
    - all transient → `retry`
    - no tokens → `failed`
    - receipts `gone` → token forgotten
  - **pgTAP:**
    - `retry` returns the row to `pending` with attempts kept, and attempts = 3 → `failed`
    - `claim_push_receipts` skips tickets newer than 15 minutes and claims each ticket once
    - `forget_push_tokens` deletes only the named tokens
    - clients have no privileges on `push_tickets`, and each function is service_role-only (the privilege sweep pattern from `reports.test.sql`)
- [ ] **Step 2: Run them.** `node --test scripts/push-sender.test.mjs scripts/push-batch.test.mjs`; `pnpm db:test`. Expected: FAIL.
- [ ] **Step 3: Implement** the migration, sender, batch module, the function wiring (the reply shape grows) and the docs.
- [ ] **Step 4: Run them again,** plus the integration suite that calls `push-dispatch` (`pnpm test:integration` with `pnpm exec supabase functions serve </dev/null` running; stop it afterwards). Expected: PASS. Then run `pnpm db:reset </dev/null`.
- [ ] **Step 5: Commit.** `Deliver pushes through Expo and read their receipts`

### Task 3: Schedules and push hygiene (database + script)

**Files:**
- **Create:**
  - the migration `20261208110000_schedules.sql`
  - the test `supabase/tests/database/schedules.test.sql`
  - the script `scripts/schedules.mjs` and its test `scripts/schedules.test.mjs`
- **Modify:**
  - the root `package.json` (`"schedules": "node scripts/schedules.mjs"`)
  - `supabase/functions/push-dispatch/index.ts`, which fetches tokens through the new function and no longer reads `push_tokens` directly
  - `README.md` ("Schedules")
  - `docs/ops/supabase.md` (a new "Schedules" section, and the runbook step "set the Vault secrets")
  - `docs/known-gaps.md`

**Interfaces:**
- **Extensions:** `create extension if not exists pg_net with schema extensions;` and `create extension if not exists supabase_vault;` (guarded the same way as `pg_cron` in `20261207110000`).
- **`private.call_function(p_name text) returns bigint`** (security definer, postgres-only):
  - It reads `vault.decrypted_secrets` named `schedules_project_url` and `schedules_service_key`.
  - When either is missing it returns null and does nothing.
  - Otherwise it calls `net.http_post(url := <url> || '/functions/v1/' || p_name, headers := jsonb_build_object('Authorization', 'Bearer ' || <key>, 'Content-Type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 55000)` and returns the request ID.
- **Cron jobs** (created idempotently by name):
  - `push-dispatch` every minute: `select private.call_function('push-dispatch')`
  - `geocode-places` every 5 minutes
  - `cleanup` at 03:17 daily: `select public.run_cleanup()`
- **`public.run_cleanup() returns jsonb`** (service_role and postgres) deletes:
  - `push_outbox` rows with status `sent` or `failed` older than 30 days
  - `push_tickets` older than 2 days
  - `follow_push_log`, `save_push_log` and `list_save_push_log` rows older than 2 days
  - `attestation_challenges` older than 1 day (once Task 4 adds it; Task 3 creates the function, and Task 4 extends it)
  
  It returns the counts per table.
- **Stuck rows:**
  - `push_outbox.claimed_at timestamptz`, set by `claim_push_batch`.
  - `claim_push_batch` also re-claims `sending` rows whose `claimed_at` is more than 10 minutes old. A re-claimed row that already has 3 attempts becomes `failed` instead.
  - `attempts` counts claims.
- **Live sessions only:** `public.push_tokens_for(p_user_ids uuid[]) returns table (user_id uuid, expo_token text)`.
  - Service_role only.
  - It returns only tokens whose user has at least one `auth.sessions` row with `not_after is null or not_after > now()`.
- **`pnpm schedules -- on | off | status [--remote]`** follows `pnpm mod`'s rules (R4: `--remote` is needed for any non-local host).
  - `on` writes the two Vault secrets with `vault.create_secret`, or `vault.update_secret` when they exist.
    - Locally the URL is the API gateway as the database container sees it. Check it with `docker network inspect`; it is usually `http://supabase_kong_finalmeal:8000`.
    - The key comes from `packages/api/.env.test.local`.
    - Remotely both come from `SCHEDULES_PROJECT_URL` and `SCHEDULES_SERVICE_KEY` in the environment.
  - `off` deletes the secrets.
  - `status` prints whether each secret exists (never its value) and the last 5 `cron.job_run_details` rows for the three jobs.

- [ ] **Step 1: Write the failing tests.**
  - **pgTAP:**
    - the three jobs exist with their schedules
    - `private.call_function('push-dispatch')` with no Vault secrets returns null and queues no `net.http_request_queue` row
    - with both secrets set inside the test, it queues one request to `<url>/functions/v1/push-dispatch`
    - a `sending` row claimed 11 minutes ago is claimed again
    - one with attempts 3 becomes `failed`
    - `run_cleanup` deletes only the old rows of each table and returns the counts
    - `push_tokens_for` drops a user whose sessions are all expired
    - privileges: clients execute none of these functions
  - **Node:** argument parsing; `--remote` is required for non-local hosts; `status` never prints a secret; `on` calls `create_secret` the first time and `update_secret` the second (fake `sql`).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `pnpm env:local` must **not** turn the schedules on: the stack stays quiet for tests.
- [ ] **Step 4: Run every suite.** `pnpm db:test`, `node --test scripts/*.test.mjs`, and `pnpm test:integration` with functions served. Then try it by hand:
  1. `pnpm schedules -- on`
  2. Queue a push by following someone in the integration helper, or with a SQL insert.
  3. Within 2 minutes the row is `sent` and `docker logs supabase_edge_runtime_finalmeal` shows the `[push:log]` line.
  4. `pnpm schedules -- off`.
  
  Run `pnpm db:reset </dev/null` afterwards.
- [ ] **Step 5: Commit.** `Schedule pushes, geocoding and cleanup`

### Task 4: Real device checks on the server (database + Edge Function)

**Files:**
- **Create:**
  - the migration `20261208120000_attestation_challenges.sql` and the test `supabase/tests/database/attestation_challenges.test.sql`
  - `supabase/functions/_shared/app-attest.ts`, `_shared/play-integrity.ts` and `_shared/apple-app-attest-root.ts` (the PEM as a string constant, with its SHA-256 fingerprint in a comment)
  - `supabase/functions/attest-device/deno.json` (the import map)
  - `scripts/app-attest.test.mjs` and `scripts/play-integrity.test.mjs`
- **Modify:**
  - `supabase/functions/_shared/attestation.ts` and `scripts/attestation.test.mjs`
  - `supabase/functions/attest-device/index.ts`, with its handler moved to `_shared/attest-device-handler.ts` (`handleAttestDevice(request, deps)`), as `delete-account` did
  - `supabase/config.toml` (`[functions.attest-device]`, the import map if the pinned CLI needs it in config)
  - the root `package.json` devDependencies
  - `packages/api/src/trust.ts` and its tests
  - `docs/ops/supabase.md` ("Trust levels and attestation", "Edge Functions", "Secrets")
  - `packages/api/src/database.types.ts`

**Interfaces:**
- **SQL:**
  - The table `attestation_challenges (id uuid pk default gen_random_uuid(), user_id uuid not null references profiles on delete cascade, challenge text unique not null, created_at timestamptz not null default now(), used_at timestamptz)`. It has no client privileges.
  - **`public.issue_attestation_challenge() returns text`:**
    - executable by `authenticated`
    - its value is 32 bytes from `extensions.gen_random_bytes`, base64url without padding
    - at most 20 per person per rolling 24 hours, after which it raises `attest_limit`
    - `profile_not_found` without a profile
  - **`public.consume_attestation_challenge(p_user_id uuid, p_challenge text) returns boolean`** (service_role only): true exactly once for an unused challenge of that user created less than 5 minutes ago, and marks it used.
  - `device_attestations.key_id text` (nullable). `record_attestation` gains `p_key_id text default null`: drop the old function and create the new one, keeping its grants and the `attest_limit` rule.
  - `run_cleanup` (Task 3) also deletes challenges older than 1 day.
- **Verifier contract:**
  ```ts
  export interface AttestationInput { platform: 'ios' | 'android'; token: string | null; challenge: string | null; keyId: string | null }
  export interface Verifier { name: 'dev' | 'none' | 'real'; verify(input: AttestationInput): Promise<{ result: AttestationResult; keyId: string | null }> }
  export function verifierFromEnv(env: { ATTESTATION_VERIFIER?: string; SUPABASE_URL?: string; APPLE_TEAM_ID?: string; IOS_BUNDLE_ID?: string; APP_ATTEST_ENV?: string; ANDROID_PACKAGE?: string; GOOGLE_SERVICE_ACCOUNT_JSON?: string }, fetchImpl?: typeof fetch): Verifier;
  ```
  - `real` routes iOS to App Attest when `APPLE_TEAM_ID` and `IOS_BUNDLE_ID` are set, and Android to Play Integrity when `ANDROID_PACKAGE` and `GOOGLE_SERVICE_ACCOUNT_JSON` are set.
  - A platform missing its secrets answers `unsupported`, with a one-time warning naming the missing names (never their values).
  - A `null` token answers `unsupported`.
- **`appAttestVerifier({ teamId, bundleId, allowDevelopment, rootPem = APPLE_APP_ATTEST_ROOT_PEM, now = () => new Date() })`** returns `passed` only when all of these hold:
  1. The base64 token CBOR-decodes to `{ fmt: 'apple-appattest', attStmt: { x5c, receipt }, authData }`.
  2. The `x5c` leaf and intermediate chain to `rootPem`, every certificate is valid at `now()` (`@peculiar/x509` `X509ChainBuilder` plus signature checks).
  3. `SHA256(authData ‖ SHA256(utf8(challenge)))` equals the leaf's extension `1.2.840.113635.100.8.2`. Its value is DER: a SEQUENCE holding a [1] tagged OCTET STRING.
  4. `SHA256` of the leaf's uncompressed EC public key equals `base64decode(keyId)`.
  5. `authData.rpIdHash` equals `SHA256(utf8(teamId + '.' + bundleId))`.
  6. The sign count is 0.
  7. The aaguid is `appattest` followed by 7 zero bytes, or `appattestdevelop` only when `allowDevelopment`.
  8. The credential ID equals `base64decode(keyId)`.
  
  Any failure is `failed`. Malformed input is `failed`, never an exception.
- **`playIntegrityVerifier({ packageName, serviceAccount: { client_email, private_key }, fetch, now })`:**
  - It gets an access token by signing a JWT with RS256 through WebCrypto: `iss = client_email`, `scope = 'https://www.googleapis.com/auth/playintegrity'`, `aud = 'https://oauth2.googleapis.com/token'`, 1-hour expiry. It POSTs that to the token endpoint and caches the result until 5 minutes before expiry.
  - It then POSTs `{ integrity_token: token }` to `https://playintegrity.googleapis.com/v1/<packageName>:decodeIntegrityToken`.
  - It returns `passed` only when all of these hold:
    - `requestDetails.requestPackageName === packageName`
    - `requestDetails.requestHash === challenge`
    - `requestDetails.timestampMillis` is within 10 minutes of `now()`
    - `appIntegrity.appRecognitionVerdict === 'PLAY_RECOGNIZED'`
    - `deviceIntegrity.deviceRecognitionVerdict` includes `MEETS_DEVICE_INTEGRITY`
  - Otherwise it returns `failed`.
  - A Google 5xx, 429 or network error **throws**, so the function answers 500 and records nothing; the app tries again next launch.
- **Handler:** the request body is `{ platform, token?, challenge?, keyId? }`. With the `real` verifier, a non-null token whose challenge doesn't `consume_attestation_challenge` records `failed`. Otherwise the earlier contract holds:
  - 405 for a method other than POST
  - `not_configured`
  - 401
  - 400 `invalid_attestation`
  - 429 `attest_limit`
  - 200 `{ result }`
  
  `record_attestation` receives `p_key_id`.
- **API:**
  - `getAttestationChallenge(client): Promise<string>` calls `issue_attestation_challenge` with `.retry(false)`.
  - `attestDevice(client, platform, token?, extra?: { challenge: string; keyId?: string })` adds the two fields to the body.

- [ ] **Step 1: Get Apple's root.** Download `Apple_App_Attestation_Root_CA.pem` from `https://www.apple.com/certificateauthority/`.
  - Put it in `apple-app-attest-root.ts` with its SHA-256 fingerprint.
  - Record in the ledger where it came from. The reviewer checks the fingerprint against Apple's page.
  - If the host is blocked from the cloud, stop and report; the controller asks Josie to allow it.
- [ ] **Step 2: Write the failing tests.**
  - **`app-attest.test.mjs`:**
    - The test builds its own root, intermediate and leaf with `@peculiar/x509` and WebCrypto P-256. The leaf carries the nonce extension and the matching public key.
    - It encodes `authData` (rpIdHash, flags, count 0, aaguid, credential ID length and ID) and the CBOR object with `cbor-x`.
    - It passes `rootPem` set to its own root.
    - Expected results:
      - a correct object → `passed` with the key ID
      - one case per rule 1–8, each broken alone → `failed`
      - `appattestdevelop` → `failed` unless `allowDevelopment`
      - garbage base64 → `failed`
      - an expired leaf (fake `now`) → `failed`
  - **`play-integrity.test.mjs`:**
    - A fake `fetch` answers the token endpoint and `decodeIntegrityToken`, and the test checks the signed JWT verifies against the test key.
    - A good payload → `passed`.
    - Each failing case → `failed`: wrong package, wrong hash, a stale timestamp, `UNRECOGNIZED_VERSION`, and no `MEETS_DEVICE_INTEGRITY`.
    - A 503 → throws.
    - A second call within the hour reuses the access token.
  - **`attestation.test.mjs`:**
    - `real` with each platform's secrets present or missing (missing → `unsupported` plus one warning)
    - `dev` on a hosted URL → `none`, which is existing behaviour
    - the handler with a fake verifier and fake fetch: an unused, valid challenge → `record_attestation` called with `passed` and the key ID; a consumed or foreign challenge → `failed`
  - **pgTAP:**
    - The challenge is 43 characters and unique.
    - The 21st challenge in 24 hours raises `attest_limit`.
    - Consuming it works once, then false.
    - Another user's challenge → false.
    - A 6-minute-old challenge → false.
    - `anon` can't issue.
    - Clients can't select the table.
    - `record_attestation` stores `key_id`.
  - **API:** unit tests for the two functions.
- [ ] **Step 3: Run them.** Expected: FAIL.
- [ ] **Step 4: Implement.**
  - Wire the import map so that both `pnpm exec supabase functions serve` and the deploy bundle resolve `@peculiar/x509` and `cbor-x`. Record in the ops doc how the pinned CLI picks up `deno.json`.
  - Keep the "no network imports" rule for every other function.
- [ ] **Step 5: Run every suite,** including `pnpm test:integration` with functions served; the existing `attest-device` integration test must still pass with `dev`. Expected: PASS. Then run `pnpm db:reset </dev/null`.
- [ ] **Step 6: Commit.** `Verify App Attest and Play Integrity on the server`

### Task 5: Development builds and app identity

**Files:**
- **Create:**
  - `packages/core/src/app-ids.ts` and its test
  - `apps/mobile/eas.json`
  - `apps/mobile/app.config.test.ts`
  - `apps/mobile/src/lib/pending-link.ts` and its test
  - `scripts/check-prebuild.mjs`
  - `apps/web/src/app/.well-known/well-known.test.ts`
- **Modify:**
  - `apps/mobile/app.config.ts` and `package.json` (adding `expo-dev-client`)
  - `.gitignore` (`apps/mobile/ios/` and `apps/mobile/android/`)
  - `apps/mobile/src/lib/push.ts` and its test (the Android channel)
  - the `apps/mobile/app/_layout.tsx` link handling, and onboarding finish / sign-in completion (routing to the pending link)
  - both `.well-known` routes
  - `.github/workflows/ci.yml` (a `prebuild` job)
  - `README.md` ("Development builds on the Mac")
  - spec §3.1 (`.well-known` real IDs from env) and §7 (Expo Go retired)

**Interfaces:**
- **`APP_IDS`:** `export const APP_IDS = { iosBundleId: 'app.finalmeal', androidPackage: 'app.finalmeal', scheme: 'finalmeal' } as const;` (Decision 1).
- **`app.config.ts`:**
  - **iOS:** `ios.bundleIdentifier = APP_IDS.iosBundleId`, `ios.associatedDomains = ['applinks:' + LINK_HOST]`. `LINK_HOST` is the host of `LINK_DOMAIN` from `@finalmeal/core` links; import it the same direct-file way as the colours.
  - **Android:** `android.package`, and `android.intentFilters` set to `[{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: LINK_HOST, pathPrefix: '/l/' }], category: ['BROWSABLE', 'DEFAULT'] }]`.
  - **Plugins:** add `['expo-notifications', { color: colors.ember, defaultChannel: 'default' }]`.
  - **`extra`:**
    - `eas.projectId` comes from `process.env.EAS_PROJECT_ID` and is left out when unset, so push stays off.
    - `appVariant` is `process.env.APP_VARIANT ?? 'development'`.
  - **Safety check:** when `APP_VARIANT` is `preview` or `production` and `EXPO_PUBLIC_SUPABASE_URL` is missing or points at `localhost`, `127.0.0.1`, `10.0.2.2` or a private address, the config throws `Production builds need the production Supabase URL.`
- **`eas.json`:**
  - `cli.appVersionSource: "remote"`
  - build profiles:
    - `development`: `developmentClient: true`, `distribution: "internal"`, `env.APP_VARIANT: "development"`
    - `development-simulator`: extends `development`, with `ios.simulator: true`
    - `preview`: `distribution: "internal"`, `env.APP_VARIANT: "preview"`
    - `production`: `autoIncrement: true`, `env.APP_VARIANT: "production"`
  - `submit.production: {}`
  - No secrets in the file; EAS environment variables come in Part B.
- **Android channel:** `registerForPushIfAvailable` creates the channel with `Notifications.setNotificationChannelAsync('default', { name: 'Final Meal', importance: AndroidImportance.DEFAULT })` before asking for a token, on Android only.
- **`.well-known`:**
  - `apple-app-site-association` builds `appIDs: [<APPLE_TEAM_ID>.<bundle>]` from `process.env.APPLE_TEAM_ID`, falling back to today's placeholder.
  - `assetlinks.json` reads `ANDROID_SHA256_CERT_FINGERPRINTS`, comma-separated, falling back to today's placeholder.
  - The package and bundle ID come from `APP_IDS`.
  - Both still answer JSON with no redirect.
- **Pending link:**
  - `setPendingLink(path)`, `takePendingLink(): string | null` (module memory) accept only `/l/<valid slug>`.
  - A `finalmeal://l/<slug>` or `https://finalmeal.app/l/<slug>` link that arrives while signed out is stored, and the person goes to Welcome.
  - When onboarding finishes or a returning person's session is ready, the app routes to it once with `router.replace`.
- **`scripts/check-prebuild.mjs`:**
  - It runs `expo prebuild --clean --no-install --platform all` in a temporary copy of `apps/mobile`.
  - It asserts:
    - `Info.plist` / `Entitlements` contain the associated domain
    - `AndroidManifest.xml` has the verified intent filter and the package
    - nothing asks for background location
  - It deletes the copy.
  - The CI job `prebuild` runs it after install.

- [ ] **Step 1: Write the failing tests.**
  - **`app.config.test.ts`:**
    - the IDs, the associated domain and the intent filter
    - `extra.eas` is absent without `EAS_PROJECT_ID` and present with it
    - the production profile with `http://127.0.0.1:54321` throws, and with `https://abc.supabase.co` doesn't
  - **`well-known.test.ts`:** the env values are used when set and the placeholders when unset.
  - **`pending-link.test.ts`:** only `/l/` slugs are accepted (`/u/x`, `javascript:`, a full URL to another host and an empty string are refused), and the link is taken once.
  - **The layout and onboarding tests:** a signed-out list link opens Welcome, and after onboarding finishes the router replaces to the list.
  - **`push.test.ts`:** the channel is created on Android before the token is requested.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Add `expo-dev-client` with `expo install`, and write the README section:
  - `pnpm --filter @finalmeal/mobile exec expo run:ios` (simulator, no Apple account)
  - `pnpm --filter @finalmeal/mobile exec expo run:android` (emulator)
  - Expo Go no longer runs the app.
  - The pending Phase 3–7 device checklists now run on development builds.
- [ ] **Step 4: Run** `pnpm --filter @finalmeal/mobile test`, `pnpm --filter @finalmeal/web test`, `node scripts/check-prebuild.mjs`, `pnpm lint && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `Move to development builds and set the app's identity and links`

### Task 6: Device checks in the app

**Files:**
- **Modify:**
  - `apps/mobile/src/lib/attestation.ts` and its test
  - `apps/mobile/app.config.ts`, adding `extra.playCloudProjectNumber` from `PLAY_CLOUD_PROJECT_NUMBER` and leaving it out when unset
  - `apps/mobile/package.json` (`@expo/app-integrity`)
  - `apps/mobile/__mocks__/@expo/app-integrity.ts`, which is new

**Interfaces:**
- `attestOncePerLaunch(client, userId)` keeps its name and its effect (keyed on the onboarded user ID), and it still never throws. Each step:
  1. **Skip.** Skip when SecureStore holds `attest:passed:<userId>`, or when this launch already ran for this user.
  2. **Challenge.** `challenge = await getAttestationChallenge(client)`.
  3. **iPhone.**
     - If `AppIntegrity.isSupported` is false (simulator), set `token = null`.
     - Otherwise:
       - `keyId` = the stored `attest:key:<userId>`, or `generateKeyAsync()` stored immediately.
       - `token = await attestKeyAsync(keyId, challenge)`.
     - On an error from `attestKeyAsync`, delete the stored key, so the next launch makes a fresh one (Apple attests a key only once), and send `token = null`.
  4. **Android.**
     - When `extra.playCloudProjectNumber` is set, call `prepareIntegrityTokenProviderAsync(number)` once per launch, then `token = await requestIntegrityCheckAsync(challenge)`.
     - Otherwise, set `token = null`.
  5. **Send.** `const { result } = await attestDevice(client, Platform.OS, token, { challenge, keyId })`. On `passed`, write `attest:passed:<userId>`.
  6. **Errors.**
     - If loading `@expo/app-integrity` throws (a stale build without the module), act as unsupported.
     - Other errors are swallowed (`__DEV__` logs only the code).

- [ ] **Step 1: Write the failing tests,** with the module mocked:
  - **iPhone:**
    - The supported path calls `generateKeyAsync` once, then `attestKeyAsync(key, challenge)`, and sends the token, the challenge and the key ID.
    - The stored key is reused on the next launch only when the previous attest failed before sending; after an attest error, the key is deleted.
    - Unsupported → `token: null`.
  - **Android:** `prepare…` happens once per launch with the configured number, and there is no call without it.
  - **Results:**
    - `passed` → no call on the next launch for that user, but a different user on the same phone does attest.
    - `failed` → attests again on the next launch.
  - **Errors:** a challenge error → no attest call and no throw.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm --filter @finalmeal/mobile test`, `node scripts/check-prebuild.mjs`, `pnpm lint && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `Send a real device check from the app`

### Task 7: Native map

**Files:**
- **Create:**
  - `packages/core/src/map-style.ts` and its test (the one recolour rule set)
  - `apps/mobile/src/map/NativePicksMap.tsx` and its test
  - `apps/mobile/__mocks__/@maplibre/maplibre-react-native.tsx`
- **Modify:**
  - `apps/mobile/src/map/PicksMap.tsx` (now a thin wrapper over the native map, keeping its props)
  - `apps/web/src/map/recolour.ts` (uses core) and its tests
  - `apps/mobile/package.json`
  - `apps/mobile/app.config.ts` (the MapLibre config plugin)
- **Remove:**
  - `apps/mobile/src/map/map-page.ts` and its test, once nothing uses them
  - `react-native-webview`, if nothing else uses it
- **Also:**
  - `docs/known-gaps.md`
  - spec §7 (native MapLibre now)

**Interfaces:**
- **Recolouring:** move the pure rules into core.
  - `paintFor(layer: StyleLayer)` moves from `apps/web/src/map/recolour.ts` to `packages/core/src/map-style.ts` unchanged, with its `StyleLayer` type.
  - Add `recolourStyle(style: { layers: StyleLayer[] }): { layers: StyleLayer[] }`, which applies `paintFor` to a style JSON's layers for the native map.
  - The web's `recolour(map)` keeps calling `setPaintProperty` with core's `paintFor`.
  - The app's WebView copy of the rules (`map-page.ts`) goes away.
  - Core's tests cover the cases both old test files covered.
- **The native map:**
  - `PicksMap` keeps its props and callbacks exactly: `bridge.ts`'s `MapPin` and `MapRegion`, selection, region changes and camera moves (`camera.ts`).
  - It renders `@maplibre/maplibre-react-native` `MapView` with `mapStyle` set to the recoloured OpenFreeMap style. It fetches the style once per app run, recolours it and caches it in memory.
  - It sets `attributionEnabled` with the attribution button visible, `logoEnabled: false` and no user location.
- **Pins:**
  - One `MarkerView` per pin, for the pins Discover already loads (no new cap).
  - Each renders the existing skull, bone-dot or ring SVG pin components inside a `Pressable`.
  - The accessibility label is `<place name>, <n> Final Meals, <m> Honorable` (only the parts that are non-zero), with `accessibilityRole="button"`.
- **Callouts** use Manrope through the existing text components.
- **Errors:** `onDidFailLoadingMap` (or a style fetch failure) shows the existing `The map didn’t load.` with `Try again`.

- [ ] **Step 1: Write the failing tests.**
  - **Core:** `paintFor` and `recolourStyle` cover the old rule cases. The app's `map-page.test.ts` is deleted with its file; the web recolour test keeps only the `setPaintProperty` wiring.
  - **`NativePicksMap.test.tsx`** (mocked module):
    - It renders one marker per pin with the label above.
    - Pressing a marker calls the selection callback with that pin.
    - A region change calls the callback with a `MapRegion`.
    - A load failure shows the error state, and `Try again` remounts the map.
    - No prop or child enables user location.
  - **The existing `PicksMap.test.tsx`** cases keep passing through the wrapper. Change only what referred to the WebView.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Add the package with `expo install`. Remove the jsDelivr loading.
- [ ] **Step 4: Run** the mobile and web unit tests, web e2e (the map pages), `node scripts/check-prebuild.mjs`, `pnpm lint && pnpm typecheck`, and the `no-location` scans. Expected: PASS.
- [ ] **Step 5: Commit.** `Draw maps with native MapLibre`

### Task 8: Apple and Google sign-in in the app

**Files:**
- **Create:**
  - `apps/mobile/src/lib/social-sign-in.ts` and its test
  - mocks for `expo-apple-authentication` and `@react-native-google-signin/google-signin`
- **Modify:**
  - `packages/api/src/auth.ts` and its tests (`signInWithIdToken`)
  - `packages/api/src/errors.ts` and its tests (`sign_in_failed`)
  - `apps/mobile/src/components/WelcomeScreen.tsx` and its test
  - the onboarding name step (prefill)
  - `apps/mobile/app/(app)/settings/index.tsx` and its test (the `Sign-in method` row)
  - `apps/mobile/app.config.ts` (`ios.usesAppleSignIn: true`; the Apple and Google plugins; `extra.google`)
  - `supabase/config.toml` (`[auth.external.apple]` and `[auth.external.google]`, disabled locally, commented for Part B)
  - spec §5.1 (the provider path skips steps 1–2)

**Interfaces:**
- **API:** `signInWithIdToken(client, input: { provider: 'apple' | 'google'; token: string; nonce?: string }): Promise<void>`. It throws the package's `ApiError` with code `sign_in_failed` on an auth error.
- **`social-sign-in.ts`:**
  - `isAppleSignInAvailable(): Promise<boolean>` is true on iOS when `AppleAuthentication.isAvailableAsync()` is.
  - `isGoogleSignInAvailable(): boolean` is true when `extra.google.webClientId` is set, and on iOS `iosClientId` too.
  - **`signInWithApple(client): Promise<{ fullName: string | null } | 'cancelled'>`:**
    - It makes a raw nonce from 32 random bytes as hex (`expo-crypto`).
    - It hashes it with SHA-256 hex and passes the hash to `AppleAuthentication.signInAsync({ requestedScopes: [FULL_NAME, EMAIL], nonce: hashed })`.
    - It sends the raw nonce to `signInWithIdToken`.
    - `ERR_REQUEST_CANCELED` → `'cancelled'`.
    - `fullName` is the joined given and family names, or null.
  - **`signInWithGoogle(client): Promise<'signed-in' | 'cancelled'>`:**
    - It calls `GoogleSignin.configure({ webClientId, iosClientId })` once, then `hasPlayServices()` on Android, then `signIn()`.
    - `type: 'cancelled'` → `'cancelled'`.
    - It passes `data.idToken` to `signInWithIdToken`.
- **Welcome** (per the Welcome board):
  - `Continue with Apple` shows only when available on iPhone; `Continue with Google` shows when configured; both sit above `Continue with email`.
  - **Styling:** follow the board. If it leaves anything open, use the existing `PrimaryButton` variants and the existing `AppleIcon` / `GoogleIcon` if they exist; otherwise add them to the icon set as on the board.
  - **While waiting:** both buttons are disabled, and a double tap runs once.
  - **Outcomes:**
    - Cancel → nothing.
    - An error → an inline error `That didn’t work. Try again, or use your email.`
    - Success → the session provider routes as for an email sign-in. A new person starts at the name step: steps 1–2 (email, code) are skipped.
  - **Apple's name:** the first time, `fullName` prefills the name step.
- **Settings:** the Account section gets `Sign-in method`, with value `Email`, `Apple` or `Google` from `session.user.app_metadata.provider`. Anything else shows `Email`. The row is not tappable.
- **Config:**
  - the plugins `expo-apple-authentication` and `['@react-native-google-signin/google-signin', { iosUrlScheme: process.env.GOOGLE_IOS_URL_SCHEME }]`, the latter only when set
  - `extra.google = { webClientId, iosClientId }` from `GOOGLE_WEB_CLIENT_ID` and `GOOGLE_IOS_CLIENT_ID`, left out when unset

- [ ] **Step 1: Write the failing tests.**
  - **API:** each provider and its nonce is passed through; an auth error → `sign_in_failed`.
  - **`social-sign-in.test.ts`:**
    - The Apple hashed nonce is `sha256(raw)`, and the raw one goes to Supabase.
    - Cancel → `'cancelled'`, with no Supabase call.
    - Google not configured → unavailable.
    - Google cancel → `'cancelled'`.
  - **`WelcomeScreen.test.tsx`:**
    - no provider buttons by default (unconfigured, as today)
    - Apple shown on iOS when available and hidden on Android
    - Google shown when configured
    - an error shows the copy, and cancel shows nothing
    - a double tap calls once
  - **The name step:** it is prefilled from Apple's name and empty without it.
  - **Settings:** the `Sign-in method` value for `email`, `apple` and `google`.
  - **`app.config.test.ts`:** `usesAppleSignIn`, and the Google plugin only when its scheme is set.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** with `expo install`.
- [ ] **Step 4: Run** the mobile and api tests, `node scripts/check-prebuild.mjs` (with and without `GOOGLE_IOS_URL_SCHEME=com.googleusercontent.apps.test`), `pnpm lint && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `Sign in with Apple or Google in the app`

### Task 9: Apple and Google sign-in on the web

**Files:**
- **Create:**
  - `apps/web/src/app/auth/callback/route.ts`
  - `apps/web/src/lib/safe-next.ts` and its test
- **Modify:**
  - `apps/web/src/components/list/SignupSheet.tsx` and its CSS (per the WebSignup board)
  - the web pending-action code (it continues after the callback)
  - `apps/web/e2e/` (a new `oauth.spec.ts`)
  - spec §5.3 (web sign-up)

**Interfaces:**
- **Which buttons show:** `NEXT_PUBLIC_AUTH_PROVIDERS`, comma-separated from `apple` and `google`, decides which buttons appear above `Continue with email` as `Continue with Apple` and `Continue with Google`. Unset means none, as today.
- **Click:** `supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` } })`.
  - `next` is the current list path plus its pending-action query, exactly what the email flow returns to (`/join` ... `&report=1` and so on).
- **`safeNext(value: string | null): string`:** returns `value` only if it starts with `/l/` or `/join`, has no `//` or `\`, and holds no control characters. Otherwise it returns `/`.
- **`GET /auth/callback`:**
  - It exchanges `code` with `exchangeCodeForSession`, using the same server client and cookie handling the web uses today, then redirects 303 to `safeNext(next)`.
  - A missing code, or a failed exchange, redirects to `safeNext(next)` with `auth_error=1`. The sheet then reopens with `That didn’t work. Try again, or use your email.`
  - A new person goes through the same `/join` finishing steps the email flow uses after the code.

- [ ] **Step 1: Write the failing tests.**
  - **`safe-next.test.ts`:** `/l/josies-vancouver?save=1` kept; `/join?next=…` kept; `https://evil.com`, `//evil.com`, `/\evil.com`, `/u/x`, `''` and `null` → `/`.
  - **`oauth.spec.ts`:**
    - With `NEXT_PUBLIC_AUTH_PROVIDERS` unset, the sheet shows only email.
    - With `apple,google`, both buttons show. Clicking Google is a request to the local `/auth/v1/authorize?provider=google` with a `redirect_to` that starts with `/auth/callback?next=%2Fl%2F` (intercept the navigation; no real provider).
    - `/auth/callback?next=https://evil.com` redirects to `/`.
    - `/auth/callback?next=/l/josies-vancouver` with no code redirects there with `auth_error=1`, and the sheet shows the error.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** The e2e config sets the provider variable only for the new spec's project, or through a test-only query flag if Next can't vary it per test; record which in the ledger.
- [ ] **Step 4: Run** the web unit tests, all web e2e, `pnpm --filter @finalmeal/web build`, `pnpm lint && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit.** `Sign in with Apple or Google on the web`

### Task 10: Crash reports (app + web)

**Files:**
- **Create:**
  - `packages/core/src/crash-scrub.ts` and its test
  - `apps/mobile/src/lib/crash-reports.ts` and its test
  - `apps/web/instrumentation.ts`, `apps/web/instrumentation-client.ts` and `apps/web/src/lib/crash-reports.ts` with its test
- **Modify:**
  - `apps/mobile/app/_layout.tsx` (init and wrap), `app.config.ts` (the Sentry plugin only when `SENTRY_ORG` and `SENTRY_PROJECT` are set; `extra.sentryDsn` from `SENTRY_DSN`)
  - `apps/web/next.config.*` (`withSentryConfig` only when `SENTRY_AUTH_TOKEN` is set)
  - both `package.json` files
  - spec §5.6

**Interfaces:**
- **`scrubEvent<T extends CrashEventLike>(event: T): T`:**
  - It removes `user` except `id`, and drops `request.data`, `request.cookies` and `request.headers`.
  - It replaces every email-like string (`/[^\s@]+@[^\s@]+\.[^\s@]+/g`) in `message`, `exception.values[].value` and `breadcrumbs[].message` / `data` values with `[email]`.
  - It drops breadcrumbs of category `console`.
  - `CrashEventLike` is a small structural type in core, with no Sentry import.
- **`initCrashReports()`** (in the app and on the web):
  - It does nothing without a DSN.
  - Otherwise it calls `Sentry.init({ dsn, environment: appVariant | VERCEL_ENV, sendDefaultPii: false, tracesSampleRate: 0, beforeSend: scrubEvent, beforeBreadcrumb })`.
  - Its user context is the profile ID only, set on sign-in and cleared on sign-out.

- [ ] **Step 1: Write the failing tests.**
  - **Scrub cases:** an email in a message, an exception value and a breadcrumb; `user.email` and `ip_address` removed; request data removed; console breadcrumbs dropped.
  - **Init:** no init without a DSN; init with the scrubber and `sendDefaultPii: false` with a DSN, in the app and on the web.
  - **Prebuild:** passes with and without the Sentry variables.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** all unit tests, the web build, prebuild check, lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit.** `Report crashes to Sentry without personal data`

### Task 11: Offline viewing

**Files:**
- **Create:**
  - `apps/mobile/src/lib/offline-cache.ts` and its test
  - `apps/mobile/src/components/OfflineBanner.tsx` and its test
- **Modify:**
  - the Feed (Following tab) screen, the You tab and the shared list screen, with their tests
  - sign-out, `leave()` after account deletion, and the switch of signed-in person (clear the cache)
  - spec §5.6

**Interfaces:**
- **The cache:**
  - `saveCached<T>(userId: string, key: CacheKey, value: T): Promise<void>`, `readCached<T>(userId, key): Promise<{ value: T; savedAt: string } | null>`, `clearCached(userId?: string): Promise<void>`.
  - `CacheKey = 'feed' | 'profile' | 'picks' | `list:${string}``.
  - **Storage:**
    - The AsyncStorage key is `cache:v1:<userId>:<key>`.
    - At most 5 `list:` entries per person, dropping the least recently saved.
    - Corrupt JSON reads as null.
- **Saving:** after each successful load, save the first feed page, `getMyProfile`, `getMyPicks` and each shared list opened.
- **Falling back:** when a load fails with the network friendly code, use the cache instead.
  - With a cache: show the cached data and `OfflineBanner` with `You’re offline. Showing what you saw last.`, and keep Try again / pull-to-refresh.
  - Without a cache: the existing error.
- **Clearing:** `clearCached()` on sign-out, deletion and whenever the session's user ID changes.

- [ ] **Step 1: Write the failing tests.**
  - **Cache:** saves and reads per user; keeps 5 lists, dropping the oldest; corrupt JSON reads as null; `clearCached` removes only `cache:v1:` keys.
  - **Each screen:**
    - A network failure with a cache shows the cached rows and the banner.
    - A non-network error shows the existing error.
    - A successful refresh hides the banner.
  - **Switching people:** signing out and in as another user never shows the first user's cache.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the mobile tests, lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit.** `Show the last-seen feed, profile and lists offline`

### Task 12: Legal pages, help and About

**Files:**
- **Create:**
  - `packages/core/src/legal.ts` and its test
  - `apps/web/src/app/{privacy,terms,help,delete-account}/page.tsx`
  - `apps/web/src/components/legal/LegalPage.tsx` with its CSS module
  - `apps/web/e2e/legal.spec.ts`
  - `apps/mobile/app/(app)/settings/about.tsx` and its test
- **Modify:**
  - the web footer (`ListFooter`): links to Privacy, Terms and Help
  - the Settings screen: the Support section rows and the version line opening About
  - the onboarding email step (the `Privacy Policy` link from the OnbEmail board)
  - `apps/mobile/package.json` (`expo-web-browser`)
  - `docs/known-gaps.md`
  - spec §1.1 (Settings) and §6 (attribution)

**Interfaces:**
- **Core constants:**
  - `SUPPORT_EMAIL = 'hello@finalmeal.app'`
  - `LEGAL_PATHS = { privacy: '/privacy', terms: '/terms', help: '/help', deleteAccount: '/delete-account' } as const`
  - `legalUrl(page: keyof typeof LEGAL_PATHS, origin = linkOrigin()): string`
  - `LEGAL_UPDATED = '2026-12-08'`
  - `CREDITS: { title: string; body: string }[]`, built from `docs/third-party/overture-places-NOTICE.txt` and the existing web footer's credits:
    - Overture
    - GeoNames (CC BY 4.0)
    - OpenFreeMap / OpenMapTiles / © OpenStreetMap contributors
- **Web pages:**
  - **Layout and styling:** server-rendered, using the web list pages' tokens and fonts. Newsreader titles and Manrope body. `Last updated 8 December 2026`.
  - **Footer:** contact through `SUPPORT_EMAIL` as a `mailto:`.
  - **Draft status:** the text is a draft for Josie's approval (Decision 8). Write it from the outlines below in plain language, with no legal boilerplate beyond what the outline lists.
  - **Privacy Policy outline:**
    1. Who we are (Final Meal, `SUPPORT_EMAIL`).
    2. What you give us: email; profile (name, @username, photo, bio, home city); picks, notes, tags, photos; follows, saves, shared lists, reports, blocks.
    3. What the app records: a push token if you allow notifications; the result of a device check and its App Attest key ID (no other device identifiers); crash reports with no email or name; our hosts' server logs, which include IP addresses.
    4. What we never collect: your current location, contacts, or advertising IDs. We don't sell data.
    5. Who can see what: Public and Private; blocks; personal tags are only yours.
    6. Services that process data for us:
       - Supabase (database, sign-in, photos)
       - Vercel (web pages)
       - Expo and Apple / Google (push delivery)
       - Apple and Google (sign-in and device checks, if you use them)
       - Resend (sign-in emails)
       - Sentry (crash reports)
       - OpenFreeMap (map tiles; sees your IP address)
       - Overture Maps and GeoNames (place and city data, no personal data)
    7. Where it's stored: the Supabase region (Decision 4).
    8. Keeping and deleting: delete your account in the app at any time, which is immediate; what's kept without your name (Decision 9 of Phase 7).
    9. Download your data (in the app, as a JSON file).
    10. Age: you must be 13 or older (Decision 8).
    11. Changes and contact.
  - **Terms outline:**
    1. Using Final Meal and your account.
    2. Your content: you own it; you let Final Meal show it to the people your settings allow.
    3. Rules: real dishes you ate; no spam, fake or paid picks, or undisclosed owner or staff picks; no harassment or other people's private information; follow the law.
    4. Reports, moderation, flagging and removal.
    5. Ending your account.
    6. The app as is: no warranty; limits of liability.
    7. Governing law: British Columbia, Canada (Decision 8).
    8. Changes and contact.
  - **Help:**
    - how to add a dish, share a list, make your account private, block or report, download your data and delete your account (one short paragraph each)
    - `Contact us` (mailto)
  - **Delete account** (Google Play's requirement):
    - title `Delete your Final Meal account`
    - the in-app steps (`Settings → Privacy & safety → Delete account`)
    - what is deleted and what is kept (Phase 7 Decision 9)
    - "Can't open the app? Email `SUPPORT_EMAIL` from the address you sign in with; we delete the account within 30 days."
- **App:**
  - **Settings:**
    - The Support section from the Settings board has `Help & feedback`, `Terms of Service` and `Privacy Policy`. Each opens `WebBrowser.openBrowserAsync(legalUrl(...))`.
    - The footer `Final Meal · version <Constants.expoConfig.version>` is pressable (`accessibilityRole="link"`) and opens `/settings/about`.
  - **About** (no board; draft board in Task 13):
    - title `About`
    - the version line
    - a `Credits` heading with each `CREDITS` entry
    - rows `Terms of Service` and `Privacy Policy`
  - **The email step:** `Privacy Policy` opens the same URL, matching the OnbEmail board's line `We never share your email. Privacy Policy`.

- [ ] **Step 1: Write the failing tests.**
  - **Core:** `legalUrl` with the default origin and with `http://localhost:3000`; `CREDITS` includes the Overture and GeoNames lines exactly as in the notice file.
  - **`legal.spec.ts`:**
    - Each page answers 200 with its `h1` (`Privacy Policy`, `Terms of Service`, `Help`, `Delete your Final Meal account`).
    - The footer links work from `/l/josies-vancouver`.
    - The deletion page shows the in-app path and the email.
    - No page loads a map or asks for location.
  - **App:**
    - The Settings rows call `openBrowserAsync` with each URL, and the version line navigates to About.
    - About lists every credit.
    - The email step's link opens the Privacy Policy.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** all unit tests, web e2e, web build, lint and typecheck. Expected: PASS.
- [ ] **Step 5: Commit.** `Add the legal, help and account-deletion pages and About`

### Task 13: Maestro flows, device checklist, docs, canvas, CI

- [ ] **Step 1: Maestro flows** (spec §10).
  - **The flows:** `apps/mobile/.maestro/` holds:
    - `sign-up.yaml`: Welcome → email → code from Mailpit through `scripts/mailpit-code.mjs`, a small helper that prints the newest code for an address → name → username → city → photo (skip) → first pick (skip) → feed
    - `add-dish-swap.yaml`: add a sixth Final Meal at Marutama, then swap out one dish
    - `share-open-web.yaml`: share `Your five`, copy the link, and open it in the browser to see the list
  - **Running them:** README "Mobile end-to-end" explains how, on the Mac with a development build: `maestro test apps/mobile/.maestro`.
  - **The helper:** gets its own `node --test`.
  - **Where they run:** the flows themselves run only on the Mac, so they are pending an idle Mac.
- [ ] **Step 2: Device checklist** in the README, "Device checklist (Phase 8a …)", pending an idle Mac. Development builds on the iPhone 17 simulator and the Pixel 10 emulator:
  1. **The app and its maps.**
     - The app starts.
     - The pending Phase 3–7 checklists run here.
     - Discover, profile and Saved maps draw natively, with pins announced by VoiceOver and TalkBack.
     - No location prompt.
  2. **Signed-out links.** A list link opened signed-out (`xcrun simctl openurl booted finalmeal://l/josies-vancouver`) returns to the list after sign-in.
  3. **Without accounts.**
     - Welcome shows only `Continue with email`.
     - Settings shows `Sign-in method Email` and the Support rows.
     - About lists the credits.
  4. **Offline.** Turn the network off and reopen the app: the feed, You and a list show the banner.
  5. **Device check on the simulator.** Pressing nothing: the device check records `unsupported` on the simulator, as expected.
  6. **Phase 2–7 device leftovers:** KeyboardAvoider with a cutout and a hidden status bar, the splash colour, and keyboard easing.
- [ ] **Step 3: Docs.**
  - **`docs/ops/supabase.md`:** schedules and Vault, push tickets and receipts, the real verifier and its secrets, the new runbook steps for Part B.
    - New secret names: `EXPO_ACCESS_TOKEN`, `APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `APP_ATTEST_ENV`, `ANDROID_PACKAGE`, `GOOGLE_SERVICE_ACCOUNT_JSON`.
  - **`README.md`:** development builds, schedules, Maestro.
  - **`docs/known-gaps.md`:**
    - removals per task
    - a new heading "Before public launch" with Decision 15's list and the anon-count item
  - **`docs/needs-from-josie.md`:** add Decisions 1–16 below as rows with their defaults. Mark rows 3–9 **Blocking Part B** with what each unlocks.
  - **`CLAUDE.md`:** Phase 8a status.
  - **`docs/build-log/phase-8a.md`:** from the ledger.
- [ ] **Step 4: Canvas.** Following `CLAUDE.md` "Updating the canvas" (check for a newer live version first), add the draft boards `About` (Settings & account section) and `WebLegal` (web section), matching what was built. Welcome, WebSignup and Settings already show the new rows.
- [ ] **Step 5: Every local check.**
  - `pnpm db:test`
  - `pnpm test`
  - `pnpm test:integration` with functions served
  - `pnpm test:e2e`
  - `node scripts/check-prebuild.mjs`
  - `pnpm lint`
  - `pnpm typecheck`
  - `pnpm --filter @finalmeal/web build`
  
  Then run `pnpm db:reset </dev/null`.
- [ ] **Step 6: Commit and push.** `Phase 8a: device checklist, docs and open decisions`. Push `phase-8a-launch-ready` and confirm CI is green, including the new `prebuild` job.

## Part B: going live (with Josie, as each account exists)

Each task lists what Josie does (accounts, payments, two-factor prompts), what Claude does, and how it is checked.
- **Keys:** they go straight into the service, Supabase secrets, EAS environment variables or a local file outside git. Never into chat or commits.
- **Runbooks:** every step is recorded in `docs/ops/` (`supabase.md`, plus new `vercel.md`, `eas.md` and `stores.md`), so production can be rebuilt from the repo.
- **Branch:** `phase-8b-go-live`.

### Task 14: Developer accounts and app IDs

- **Josie:**
  - **Apple:** enrol in the Apple Developer Program (Decision 2). It can take a few days, so start first.
  - **Google:** create the Google Play Console account and a Google Cloud project.
  - **Expo:** create the Expo account.
  - **Confirm the IDs (Decision 1).** This can't be undone once a build is uploaded.
- **Claude, with Josie at the console:**
  - **Apple:**
    - Register the App ID `app.finalmeal` with Sign in with Apple, App Attest, Associated Domains and Push Notifications.
    - Create an APNs key and hand it to EAS credentials.
    - Create a Services ID and key for web Sign in with Apple.
  - **Google:**
    - Create the Play app `app.finalmeal`.
    - Link Play Integrity to the Cloud project and create a service account with only the Play Integrity role.
    - Create the OAuth clients: web, iOS, and Android with the upload and app-signing SHA-256.
  - **Expo:** `eas init` to get the project ID, and `eas credentials`.
- **Recorded:** `docs/ops/stores.md` and `docs/ops/eas.md`, with IDs and the console paths but no secrets. Fill `EAS_PROJECT_ID`, the Team ID and the fingerprints into the env and runbooks.

### Task 15: Production backend

- **Josie:**
  - **Supabase:** create the Supabase account and Pro organisation (Decision 4).
  - **Resend:** create the account.
  - **Cloudflare:** add DNS records when asked, and set up Email Routing for `hello@finalmeal.app` to her own inbox (Decision 7).
  - **Geocoding:** choose the geocoding provider (needs row 32).
- **Claude:**
  - **Create and link the project** in the chosen region.
  - **Before pushing,** run the ops checklist "Before the first production push":
    - locale check
    - the production auth settings in a `[remotes.production]` block of `config.toml`, if the pinned CLI supports it; otherwise a documented production override file
    - SMTP through Resend from `Final Meal <signin@finalmeal.app>`, with SPF, DKIM and DMARC at Cloudflare
    - the Apple and Google providers
    - `site_url` `https://finalmeal.app`, with the callback and app redirect URLs
  - **Deploy:** `db push --include-all`, `config push`, `functions deploy`.
  - **Check:** the service key `push-dispatch` and `geocode-places` receive passes their check. If the hosted key isn't a JWT, switch those two to `verify_jwt = false`; they compare the key themselves.
  - **Secrets:** set them. `PUSH_SENDER=log` and `ATTESTATION_VERIFIER=none` until Task 18.
  - **Vault:** set the secrets with `pnpm schedules -- on --remote`.
  - **Checks:** verify the buckets; import the cities; import the Metro Vancouver places (Decision 5).
  - **Codes:** send a real code to a real inbox, and check the wrong-code and expired-code copy (known gap).
- **Checked:** `pnpm schedules -- status --remote` shows the jobs running.

### Task 16: Web on finalmeal.app

- **Josie:** create the Vercel account (Pro) and connect GitHub. Add the Cloudflare DNS records Claude lists.
- **Claude:**
  - **Project:** a Vercel project for `apps/web` (monorepo root, pnpm).
  - **Environment variables:**
    - Supabase URL and anon key
    - `NEXT_PUBLIC_LINK_ORIGIN=https://finalmeal.app`
    - `NEXT_PUBLIC_AUTH_PROVIDERS=apple,google`
    - `APPLE_TEAM_ID`
    - `ANDROID_SHA256_CERT_FINGERPRINTS`
    - the Sentry variables
  - **Domain:** `finalmeal.app`, with a `www` redirect.
  - **Checks:**
    - The preview image uses the brand fonts in production (OG font tracing).
    - Apple's AASA validator and Google's Digital Asset Links tester pass.
    - Re-check OpenFreeMap's terms and capacity.
- **Recorded:** `docs/ops/vercel.md`.

### Task 17: Builds for testers

- **Josie:**
  - **Testers:** add testers in App Store Connect (internal) and to the Play internal-testing list (Decision 3).
  - **Store forms:** fill in the store questions only she can answer: age rating, content declarations and contact details. Claude drafts the answers.
- **Claude:**
  - **EAS environment variables** for `preview` and `production` (Supabase, Google client IDs, Play cloud project number, Sentry).
  - **Builds:** `eas build --profile production` for both platforms.
  - **Submission:** `eas submit` to TestFlight and Play internal testing.
  - **Source maps:** upload them to Sentry.
- **Checked:** Josie installs from TestFlight and the Play testing link on her own phones (spec §11, "install on her own phone").
- **Recorded:** `docs/ops/eas.md`.

### Task 18: Switch on, tester run, merge

- **Claude:**
  - **Secrets:** set `ATTESTATION_VERIFIER=real` with the Apple and Google secrets, and `PUSH_SENDER=expo`.
  - **Run with Josie** on her phones, through every MVP flow (spec §1.1):
    - sign up with Apple, Google and email
    - add, swap and promote
    - follow and get a real push
    - Discover
    - share a list and open it on the web
    - report and block
    - download your data
    - delete a throwaway account
    - see the device check record `passed` and trust follow
  - **Close out:** update `CLAUDE.md` (Phase 8 done), `docs/known-gaps.md`, `docs/needs-from-josie.md` and `docs/build-log/phase-8b.md`; run the whole-branch review; ask Josie before merging.

## Phase 8 done means

- **Part A:** the app runs as development builds on the Mac's simulators, with:
  - native maps
  - provider sign-in, hidden until configured
  - the device check, push, crash reports and offline viewing all built and tested
  - legal and help pages
  - every local check and CI green

  Device runs are done or marked pending an idle Mac.
- **Part B:** Josie and her testers install Final Meal from TestFlight and Google Play internal testing, sign in with Apple, Google or email against the production backend at finalmeal.app, and use every MVP flow. Pushes arrive, Play-installed and App Store builds pass the device check so trust works, crashes reach Sentry without personal data, and production can be rebuilt from the runbooks.

## Decisions for Josie

Each has a default this plan builds. Change any of them and Claude updates the plan or the app.

1. **App IDs** (permanent once a build is uploaded): `app.finalmeal` for both the iPhone bundle ID and the Android package.
2. **Developer accounts as an individual or a company.**
   - **Default:** enrol as an individual now. Your name shows as the seller; Apple can convert to an organisation later.
   - **A company account** needs a registered business and a free D-U-N-S number, which can take up to two weeks.
   - **Google Play** works the same way. New personal Play accounts must run a closed test with at least 12 testers for 14 days before a public release. That doesn't affect internal testing.
3. **Testers:** start with internal testing only.
   - **TestFlight:** up to 100 people you add to App Store Connect, with no Apple review.
   - **Google Play internal testing:** up to 100 email addresses.
   - **External testing** (Apple's beta review, public links) comes later.
4. **Hosting:** Supabase Pro in the **Canada (Central)** region (early users are in Vancouver; data stays in Canada) and Vercel Pro, per spec §9 (about $50–80 a month, plus Apple's $99 a year and Google's $25 once).
5. **Places in production:** Metro Vancouver to start (the same 11,744 places as locally), plus any city a tester asks for. The worldwide import (millions of places, more database space) waits for public launch.
6. **Sign-in:**
   - **iPhone:** Apple, Google and email.
   - **Android:** Google and email (Apple sign-in on Android needs a browser hop; it can come later).
   - **Web:** Apple, Google and email.
7. **Email:**
   - **Codes:** sent from `Final Meal <signin@finalmeal.app>` through Resend.
   - **Support:** the address `hello@finalmeal.app` forwards to your inbox with Cloudflare Email Routing (free). You set the forwarding yourself, so your personal address is never in the code.
8. **Legal pages:**
   - **Drafting:** Claude drafts the Privacy Policy, Terms of Service and Help from the outlines in Task 12. They say "Final Meal" as the operator, British Columbia law and a minimum age of 13.
   - **Your approval:** you approve them before testers get access.
   - **Lawyer:** a lawyer's review is recommended before public launch.
9. **About & credits:** tapping the version line at the bottom of Settings opens an About screen with the version and the data credits. It has no board; Claude adds a draft board.
10. **Offline:** the first page of your feed, your profile and picks, and the last 5 shared lists you opened, with `You’re offline. Showing what you saw last.`
11. **Crash reports:** Sentry, errors only, with no emails, names, IP addresses or request bodies.
12. **Device check:**
    - **How often:** one check per account per phone. A failed or unsupported check tries again on the next launch.
    - **Development builds:** builds from Xcode count only on a development stack.
    - **Android:** only builds installed from Google Play pass, so testers must install from the Play testing link to become trusted.
13. **Schedules:** pushes go out every minute and new custom spots are placed every 5 minutes. Old push records are cleaned up daily and kept 30 days.
14. **Counts stay live for testers.** Batches (spec §4) come before public launch.
15. **Left for public launch** (not needed for testers):
    - App Store and Google Play buttons on the web, and `Open in app` trying the app first
    - over-the-air updates
    - a confirmation email after deleting an account
    - stripping photo metadata on the server
    - remembering the exact onboarding step
    - caching the preview image
    - batched counts
    - the worldwide places import and a monthly refresh schedule (by hand until then)
    - phone checks for flagged accounts
16. **New copy** (not on the canvas):
    - `That didn’t work. Try again, or use your email.`
    - `Sign-in method` values `Email`, `Apple` and `Google`
    - `You’re offline. Showing what you saw last.`
    - `About`, `Credits` and the credit lines
    - the four web pages' titles and text (Decision 8)
    - `Production builds need the production Supabase URL.`, which only developers see
