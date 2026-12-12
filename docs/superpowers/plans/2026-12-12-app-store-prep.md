# App Store preparation that needs no accounts

**Goal:** close the App Store items that need none of Josie's accounts, so that once the accounts exist, the first iPhone build can go to TestFlight and review without code changes. Josie asked on 2026-12-12: "Get this App Store ready".

**Branch:** `claude/cool-knuth-zsvsi2` (from `main` at 963cf83). **Spec:** `docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md`. **Sources:** `docs/known-gaps.md` ("Phase 8 Part B: blocking App Store submission"), `docs/store/listing-draft.md` ("Apple App Privacy"), and the Phase 8 plan's Global Constraints, which still bind.

## Global Constraints

- All `CLAUDE.md` rules and the Phase 8 plan's Global Constraints apply:
  - never commit `.env*` files, keys, `.p8` files or signing files;
  - logs never print tokens, keys or emails;
  - Supabase is codified, with each change recorded in `docs/ops/supabase.md`;
  - the spec changes in the same commit as the behaviour.
- Account-gated behaviour stays off by default: with no new secret or variable set, the app, web and functions behave as on `main`.
- **New copy (one string, listed for Josie as P8-18):** `Change your name`, a text button on the username step that shows only when the name or handle was refused by the word filter.
- Markdown is edited by hand, never run through Prettier.
- Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and the session line the controller gives.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` and the affected tests pass before each commit.

## Task 1: iOS privacy manifest

**Why:** since May 2024 Apple rejects uploads whose app or SDKs use "required reason" APIs without a privacy manifest (`PrivacyInfo.xcprivacy`) declaring them (ITMS-91053). The manifest must also agree with the App Privacy answers in `docs/store/listing-draft.md`.

**Files:** `apps/mobile/app.config.ts` (+ `app.config.test.ts`), `scripts/check-prebuild.mjs` (+ its test if one exists), `docs/store/listing-draft.md`, `docs/ops/eas.md` (a short note) or `docs/ops/stores.md`, `docs/known-gaps.md` only if a line changes.

1. Find out what Expo SDK 58's prebuild already generates. Run `node scripts/check-prebuild.mjs`, or `expo prebuild --clean --no-install --platform ios` in a temporary copy the same way. Report whether `ios/<App>/PrivacyInfo.xcprivacy` exists and what it declares. Also report which installed native packages ship their own `PrivacyInfo.xcprivacy`: search `node_modules` for that file name under the app's dependencies.
2. Set `ios.privacyManifests` in `app.config.ts`:
   - `NSPrivacyTracking: false` and `NSPrivacyTrackingDomains: []`.
   - `NSPrivacyAccessedAPITypes` covering the app-level reasons React Native and Expo need:
     - `NSPrivacyAccessedAPICategoryUserDefaults` with `CA92.1`
     - `NSPrivacyAccessedAPICategoryFileTimestamp` with `C617.1` and `0A2A.1`
     - `NSPrivacyAccessedAPICategorySystemBootTime` with `35F9.1`
     - `NSPrivacyAccessedAPICategoryDiskSpace` with `E174.1` and `85F4.1`
     Keep only categories that step 1 or the RN/Expo docs show are used. Say in the report which ones you kept and why.
   - `NSPrivacyCollectedDataTypes` matching the listing draft's Apple table, every one linked, not tracking, purpose `NSPrivacyCollectedDataTypePurposeAppFunctionality`:
     - EmailAddress
     - Name
     - PhotosorVideos
     - OtherUserContent
     - UserID
     - DeviceID
     - CrashData
     - CoarseLocation
3. Unit test in `app.config.test.ts`: tracking false, the categories and reasons present, the eight collected types present with tracking false and linked true.
4. `scripts/check-prebuild.mjs`: assert that the generated `PrivacyInfo.xcprivacy` exists, has `NSPrivacyTracking` false, and lists the UserDefaults category. Run it locally and report the output.
5. Docs: in `docs/store/listing-draft.md`, add a short "Privacy manifest" note under the Apple App Privacy section saying the manifest declares the same data types and must change with them. Add one line to the Part B runbook where the first iPhone upload happens: if App Store Connect emails an ITMS-91053 or 91061 warning, add the named reason to `ios.privacyManifests` (or update the named SDK).

## Task 2: A refused name during sign-up

**Why:** during sign-up the name is saved together with the handle on the username step. If the word filter refuses the name, the message appears beside the handle and the person can't tell which to change.

**Files:** `apps/mobile/app/(onboarding)/username.tsx` (+ its test if the onboarding screens have tests; otherwise add a focused one next to the existing mobile tests), the spec (onboarding steps), `docs/needs-from-josie.md` (P8-18 with the new copy, under Phase 8 decisions, as built).

1. When `createMyProfile` fails with the friendly code `blocked_words`, keep the existing message (`friendlyMessage(e)`) and also show a text button `Change your name` under it. It goes back to the name step with the name pre-filled. `name.tsx` already reads `first` and `last` params. If going back with `router.back()` keeps the fields, use that; otherwise pass the params.
2. No new database behaviour and no change to which field is reported. The error stays the bare code.
3. Test: on `blocked_words` the message and the `Change your name` button show; on other errors the button does not show.
4. Spec: one sentence in the onboarding section.

## Task 3: `pnpm config:push` that keeps Apple and Google sign-in on

**Why:** with the pinned CLI, `enabled` for Apple and Google can't come from the environment, so every `supabase config push` turns both providers off until someone re-enables them in the dashboard (known-gaps, "A `pnpm config:push` wrapper").

**Files:** `scripts/config-push.mjs` (new) + `scripts/config-push.test.mjs`, root `package.json` (`config:push` script), `docs/ops/supabase.md` (runbook step 10 and the section that tells you to re-enable), `docs/known-gaps.md` (remove the two lines this closes, or reword them to what remains).

1. `pnpm config:push -- --project-ref <ref>`:
   - Copies `supabase/` to a temporary folder outside the repo.
   - In the copy only, sets `enabled = true` in `[auth.external.apple]` and `[auth.external.google]`.
   - Runs the pinned CLI's `supabase config push --project-ref <ref>` with `--workdir` pointing at the copy (or `cwd`, whichever the CLI supports).
   - Removes the copy afterwards, even on failure.
2. It refuses to run, naming the missing variable and never printing values, unless the variables `config.toml` reads for those providers are set:
   - `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID`
   - `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET`
   - `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`
   - `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`
   Check the exact names in `config.toml`. `--project-ref` is required.
3. The TOML change is a pure exported function (`enableProviders(text)`) that changes only the `enabled` line inside those two tables. It throws if either table or its `enabled` line is missing, so a CLI or config change can't silently skip it.
4. Tests (`node --test`):
   - the transform flips exactly two lines and leaves every other byte alone;
   - a missing table throws;
   - the missing-variable and missing-ref errors name the problem without printing values;
   - the command it would run, with the CLI call stubbed, uses the copy and cleans up on failure.
5. Docs: runbook step 10 uses `pnpm config:push -- --project-ref <ref>` and drops "re-enable them after every later push". Known-gaps lines updated.

## Done means

All three tasks reviewed, one whole-branch review with its fixes, CI green, then Josie decides on the merge.
