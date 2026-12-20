# Final Meal

A social food app (iOS, Android, web). Each person picks the five dishes for their final meal plus unlimited Honorable Mentions, follows friends, explores a map, and shares live lists by link.

## Who does what

- **Josie Hamilton** is the product designer and owner. She makes product and design decisions.
- **Claude builds everything** (code, infrastructure, deployment). Bring Josie product and design questions with a recommendation, in plain language. Always tell her when you're stuck or need something from her (accounts, keys, decisions, assets).

## Where things live

| What | Where |
|---|---|
| MVP design spec (decisions, architecture, data model, flows, phases) | `docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md`, the source of truth for building |
| Implementation plans (one per build phase) | `docs/superpowers/plans/` |
| Screen designs (live) | Claude Design canvas: https://claude.ai/artifact/EJSWeoSKuhgowyi5jeWzPc |
| Screen designs (snapshot in git) | `design/canvas/project/*.dc.html` + `canvas.json`, a copy of every board for offline reference |
| Canvas generator | `design/canvas-generator/gen.py` (see its README) |
| Brand marks (skull logo) | `design/brand/` |
| Known gaps and what each phase must close | `docs/known-gaps.md` |
| Remote | https://github.com/josiehamilton/finalmeal |
| Old Flutter prototype | archived separately ("Final Meal Archive" repo); nothing from it is reused |

## Current status

- **Phase 1 (Foundations): done and merged to `main`** (2026-10-27). Monorepo, brand tokens, local Supabase schema/RLS/seed, typed API client, web and mobile foundation screens, CI.
- **Phase 2 (Accounts & profile): merged to `main`** (2026-10-27).
- **Phase 3 (Places, dishes & your Final Meal): merged to `main`** (2026-11-03); some device checks are still open (README Phase 3 checklist). Earlier note: built, reviewed and fixed on branch `phase-3-wrap-up` Tasks 1–8 reached `main` on 2026-10-28 at Josie's request. The wrap-up branch adds the Task 8 review fixes and the final whole-branch review fixes (Opus 5.5 reviews, Sonnet 5.5 fixes). **Still open:** most device checks. The Mac was too overloaded to finish them, so the remaining steps are in README "Device checklist (Phase 3, pending an idle Mac)". Also open: decisions 15–19 in the needs list. Plan: `docs/superpowers/plans/2026-10-27-phase-3-places-dishes.md`; earlier handoff: `docs/handoff/2026-10-28-phase-3-handoff.md`. Next: Phase 4 (social & feed) plan.
- **Phase 4 (Social & feed): merged to `main`** (2026-11-05). Follows with requests and approval, other people's profiles, follow lists, Find people, Following and Nearby feeds, pick detail for anyone's pick, Save to try and Saved, Activity, notification settings, and a push queue with a log-only sender (real delivery is Phase 8). Device checks are pending an idle Mac (README "Device checklist (Phase 4 …)"). Plan: `docs/superpowers/plans/2026-11-03-phase-4-social-feed.md`; build log: `docs/build-log/phase-4.md`. Next: Phase 5 (Discover).
- **Phase 5 (Discover): merged to `main`** (2026-12-06). Discover map (MapLibre in a web view with OpenFreeMap, pins, in-view sheet, filters, List view), one Search screen (People, Dishes, Spots), maps on profiles and Saved, and a geocoder for custom spots (`pnpm geocode`; mock locally, production provider pending). Device checks are pending an idle Mac (README "Device checklist (Phase 5 …)"). Plan: `docs/superpowers/plans/2026-11-05-phase-5-discover.md`; build log: `docs/build-log/phase-5.md`.
- **Phase 6 (Sharing & web): merged to `main`** (2026-12-07). Share a list by link (your five, everything, a city, a food type, a tag or a custom mix), Shared links and edit in Your lists, the shared list screen in the app, the public web list and map with a link preview image, shared lists in Search, and a small web sign-up that finishes a save or follow. Device checks are pending an idle Mac (README "Device checklist (Phase 6 …)"). Plan: `docs/superpowers/plans/2026-11-26-phase-6-sharing.md`; build log: `docs/build-log/phase-6.md`. Next: Phase 7 (Trust & safety) plan.
- **Phase 7 (Trust & safety): merged to `main`** (2026-12-08). Trust levels that decide whose picks count (new accounts, trusted and flagged), reports on people, picks, spots and lists with a `More options` menu, blocking and Blocked accounts, Download my data (JSON), account deletion confirmed with a fresh email code, private-account and block rules enforced in the database, limits with friendly messages, `Report this list` on the web, and the `pnpm mod` moderation tool. Draft canvas boards for the new screens and an updated Privacy board. Device checks are pending an idle Mac (README "Device checklist (Phase 7 …)"). Plan: `docs/superpowers/plans/2026-12-07-phase-7-trust-safety.md`; build log: `docs/build-log/phase-7.md`. Next: Phase 8 (launch).
- **Phase 8a (Launch readiness, Part A): merged to `main`** (2026-12-09). Everything that needs no accounts: schedules for pushes and geocoding, push receipts, real App Attest and Play Integrity verifiers, development builds with app links, native maps, Apple and Google sign-in (app and web), Sentry, offline viewing of the last-seen feed, profile and lists, the Privacy Policy, Terms, Help and deletion pages, About, Maestro flows and a hardened CI database start. Everything account-gated is off until its value is set. Device checks are pending an idle Mac (README "Device checklist (Phase 8a …)"). Part B (going live: Supabase, Vercel, EAS, the stores) needs Josie's accounts and decisions (`docs/needs-from-josie.md`, rows 3–9 are **Blocking Part B**). Plan: `docs/superpowers/plans/2026-12-08-phase-8-launch.md`; build log: `docs/build-log/phase-8a.md`. Next: Phase 8 Part B (branch `phase-8b-go-live`).
- **Phase 8a follow-ups and Part B preparation: merged to `main`** (2026-12-09). Final-review leftovers, Prettier formatting with `pnpm format` / `pnpm format:check` (in CI), and the Part B runbooks: `docs/ops/stores.md`, `docs/ops/eas.md`, `docs/ops/vercel.md`, plus the store listing draft `docs/store/listing-draft.md`. Plan: `docs/superpowers/plans/2026-12-09-phase-8a-followups.md`.
- **Pre-launch work that needs no accounts: merged to `main`** (2026-12-12). Approximate location only for the home-city lookup (rounded to about 2 km), `pnpm mod -- delete-account <email> [--confirm]` for email deletion requests, Apple `client_id` from the environment and the export-compliance flag, Apple sign-in revoked on account deletion from an iPhone (off until `APPLE_SIGN_IN_KEY_ID` / `APPLE_SIGN_IN_PRIVATE_KEY` are set), and `pnpm functions:check` (Deno type check, in CI). Plan: `docs/superpowers/plans/2026-12-11-pre-launch-no-accounts.md`.
- **Word filter: merged to `main`** (2026-12-12). The database refuses slurs and hate speech in everything others can read (names, usernames, bios, dish names, custom spots, notes, tags, shared lists) with the code `blocked_words` and the message "That includes a word we don’t allow on Final Meal."; ordinary swearing is allowed. The list lives only in `supabase/migrations/20261212100000_word_filter.sql` (never print it); grow it from reports. The Terms gained the zero-tolerance line. Plan: `docs/superpowers/plans/2026-12-12-word-filter.md`.
- **App Store preparation that needs no accounts: merged to `main`** (2026-12-12). The iOS privacy manifest (`ios.privacyManifests`, checked in the prebuild job), `Change your name` when the word filter refuses a name at sign-up, `pnpm config:push -- --project-ref <ref>` (pushes Supabase config with Apple and Google sign-in on, and refuses a local `site_url`), iPhone builds that refuse Google sign-in without Sign in with Apple, and camera and photo messages that cover dish photos. Plan: `docs/superpowers/plans/2026-12-12-app-store-prep.md`. What's left for the App Store needs Josie's accounts and decisions (`docs/needs-from-josie.md`).
- **Easier sharing: merged to `main`** (2026-12-20). Sharing your picks in a city is the main share: a share icon in the Home header, `Your picks by city` first on the Share hub (a city chip opens the phone's share sheet straight away), `Share your {City} picks` on the You tab, a share icon for your five, and a once-per-city invitation when a city reaches 3 picks (P8-20, approved by Josie). Draft canvas boards are updated. Device checks are pending an idle Mac (README "Device checklist (Easier sharing …)"). Plan: `docs/superpowers/plans/2026-12-20-easier-sharing.md`.
- **Places data now comes from Overture Maps: merged to `main`** (2026-12-05). 11,744 real Metro Vancouver places in `supabase/seed/places_vancouver.sql`; plan `docs/superpowers/plans/2026-12-05-places-overture.md`. Merged with Phase 6 on 2026-12-07 (the web footer now credits Overture).
- **Leftovers and later work:** `docs/known-gaps.md`.
- **What Claude needs from Josie** (accounts, keys, design, decisions): `docs/needs-from-josie.md`. Keep it current: add each new need when it comes up and move items to "Done" when she finishes them. Remind her of anything that's about to block a phase.
- **Product framing:** Final Meal is a post-meal diary. People often log dishes after they've left, so features must never depend on the phone's current location. Places are found by a chosen city; custom spots take an address, not a map pin.
- **Dev:** `pnpm bootstrap` once, then `pnpm dev` (web at http://localhost:3000, Expo for the mobile app). See `README.md`.
- **Devices (Josie's Mac only):** iPhone 17 simulator and the `Pixel_10` Android emulator, both running the app as development builds (Expo Go was retired in Phase 8a).
- **Domain:** `finalmeal.app` (bought 2026-12-05 at Cloudflare, which runs its DNS). The code now uses `finalmeal.app` (`LINK_DOMAIN`; local stacks override with `http://localhost:3000`). DNS records come in Phase 8.
- **Placeholders until Josie decides:** a generated ember-skull app icon and splash.

## How we build (works with or without workflow plugins)

1. **Spec, then plan, then build.** Josie approves the spec and each phase's plan before code. Plans live in `docs/superpowers/plans/` and list tasks with exact files, interfaces, copy and tests.
2. **One task at a time, test first.** For each task, write the failing tests, see them fail, implement, see them pass, then commit with the co-author line.
3. **Builder and reviewer are different agents.** A Sonnet 5.5 subagent builds each task from the plan's task text. An Opus 5.5 subagent reviews the diff against the task and the spec before the next task starts. Fixes go back to the builder, and the reviewer re-checks only the fix.
4. **Keep a progress ledger** in `.superpowers/sdd/<plan-name>/progress.md` (gitignored): one line per task started, fixed and completed with commit ranges, plus every decision made on Josie's behalf (`Ruling: what — why — cost if wrong`). After a context reset, trust the ledger and `git log`.
5. **Finish with one whole-branch review on Opus 5.5,** fix its findings in one round, push the branch, confirm CI is green, then ask Josie before merging into `main`. Report every ruling to her.
6. **Decide, don't stall.** Make reasonable calls when the plan is unclear, and record them. Only stop for Josie on: anything destructive or irreversible, security-sensitive actions, merging/pushing to `main` or publishing, accounts or keys she must create, or a plan so broken every path is a guess.

## Cloud session vs Josie's Mac (Phase 2)

- **In a cloud session:** build and test Tasks 1–5, 7 and 8 fully (unit tests, pgTAP, API integration against local Supabase in Docker, web e2e if the Playwright domains are allowed). In Task 2, download.geonames.org is probably not on the cloud's allowed list. Skip the optional full city import (`pnpm db:import-cities`) and rely on the dev seed, or ask Josie to add the domain.
- **Needs Josie's Mac:** the simulator checks in Task 6 Step 4 and Task 9 Steps 1–2 (iPhone 17 and Pixel 10). In a cloud session, do everything else in those tasks, mark the device steps "pending Mac" in the ledger and the final report, push the branch, and tell Josie to run them from a session on her Mac.

## Working rules

- **Models:** use Opus 5.5 for planning, specs and reviews; Sonnet 5.5 for implementation (e.g. Sonnet subagents run the tasks in an implementation plan).
- **Spec first.** Don't build features that aren't in the spec without asking Josie. If something in the spec changes, update the spec in the same change.
- **The canvas is the visual source of truth.** Screens should match their artboards. Brand: ember `#C04B28`, ember glow `#E8693F` (no other accent colours); Instrument Serif wordmark, Newsreader display, Manrope UI; the skull marks Final Meal only.
- **Updating the canvas:**
  1. Copy `gen.py` to a scratch folder and edit it there.
  2. Run `python3 gen.py`.
  3. Publish the changed boards with the Artifact tool (`url` = the canvas, `root` = the generated `canvas` folder).
  4. Copy `gen.py` back into `design/canvas-generator/` and refresh the snapshot in `design/canvas/project/`.
  5. Before publishing, check whether the canvas has a newer version (Josie may hand-edit). If it does, read the changed boards and merge first.
- **Commits:** small, descriptive, and ending with the co-author line. Never commit `.env` files or secrets.
- **Supabase is codified:** schema and policy changes go only through `supabase/migrations/`, settings through `supabase/config.toml`, and functions through `supabase/functions/`; record each one in `docs/ops/supabase.md` (the local→prod runbook). `seed.sql` is dev-only. No hand edits in Studio. This keeps local and prod in sync.
- **Local first:** the backend runs in Docker via `pnpm db:start`; cloud setup happens in Phase 8.

## Working in a cloud session

A cloud session (claude.ai/code) works on a fresh copy of this repository. This file, the spec, the plans and the design snapshot come along; personal notes and plugins from Josie's Mac do not.

- **Already there:** Node 22, pnpm, `gh` and Docker (`docker compose` works). With the default "Trusted" network access, npm, GitHub and the Docker registries are reachable, so the local Supabase backend runs in a cloud session just like on the Mac.

**Setting up the cloud environment** (claude.ai/code, environment settings):

1. **Network access:** choose "Trusted" (the default). Don't pick "None".
2. **Web end-to-end tests (optional):** Playwright downloads its browser from hosts outside the Trusted list. To run `pnpm test:e2e` in the cloud, choose "Custom" (keep the Trusted list included if it offers that), then add these two under "Custom allowed domains": `cdn.playwright.dev` and `playwright.download.prss.microsoft.com`. In a session, run `pnpm --filter @finalmeal/web exec playwright install --with-deps chromium` once. If you'd rather skip this, leave web e2e to CI, which runs it on every push.
3. **Setup script:** setup scripts run **before the repository is cloned**, so they must not reference project files. Node 22, pnpm and Docker are already installed. Paste the script below. It only pre-pulls the Supabase Docker images so they're cached with the environment, and it always exits 0. **When the pinned Supabase CLI version changes, update this image list** (`docker ps --filter name=supabase_ --format '{{.Image}}'` while the local stack runs).

   ```bash
   #!/bin/bash
   # Final Meal cloud setup. Runs before the repo is cloned; pre-pulls Supabase images for CLI 2.121.0.
   if ! docker info >/dev/null 2>&1; then
     (dockerd >/tmp/dockerd.log 2>&1 &)
     for i in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
   fi
   for img in \
     public.ecr.aws/supabase/postgres:17.11.0.004 \
     public.ecr.aws/supabase/gotrue:v2.197.0 \
     public.ecr.aws/supabase/postgrest:v16.4 \
     public.ecr.aws/supabase/storage-api:v1.82.1 \
     public.ecr.aws/supabase/realtime:v2.143.4 \
     public.ecr.aws/supabase/kong:2.8.1 \
     public.ecr.aws/supabase/mailpit:v1.31.3 \
     public.ecr.aws/supabase/postgres-meta:v0.100.0 \
     public.ecr.aws/supabase/studio:2026.10.12-sha-3699278 \
     public.ecr.aws/supabase/edge-runtime:v1.77.4 \
     public.ecr.aws/supabase/logflare:1.53.0 \
     public.ecr.aws/supabase/vector:0.58.0-alpine
   do
     docker pull -q "$img" >/dev/null 2>&1 &
   done
   wait
   echo "Final Meal setup done."
   exit 0
   ```
4. **Secrets:** none needed for local-only work. Don't paste keys into the environment settings.

**First steps in every cloud session** (before anything else):

1. `pnpm install --frozen-lockfile`. It installs everything, including the pinned Supabase CLI, and takes a minute or two.
2. When a task needs the database: `pnpm db:start`, then `pnpm env:local`. The first start in a session downloads the backend's Docker images and takes a few minutes.

- **Who tests what:** a cloud session builds and tests code for web, Android and iOS (unit tests, API integration tests, web end-to-end). Looking at the app on the iPhone Simulator or an Android emulator happens on Josie's Mac. Expo cloud builds come in Phase 8.
- The rules above (models, spec first, Supabase codified, no secrets in commits) apply in cloud sessions too.
