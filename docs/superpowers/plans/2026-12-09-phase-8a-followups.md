# Phase 8a follow-ups

Small leftovers from the Phase 8a final review (`docs/known-gaps.md`, "Phase 8: launch"), plus code formatting. Josie approved the scope in chat on 2026-12-09 ("do 1 then 2"). Branch `claude/cool-knuth-zsvsi2` from `main` (aea975b). No new features, no spec change except where noted.

**Global constraints:** the same as Phase 8a. Test first. Supabase changes only through new migrations (none expected). No secrets. Commits end with the co-author line.

## Task 1: Leftovers

**Files:**
- `apps/mobile/.maestro/add-dish-swap.yaml`
- `supabase/functions/_shared/push-sender.ts` and `push-sender.test.mjs`
- `apps/mobile/src/providers/SessionProvider.tsx` and its test
- `apps/web/e2e/oauth.spec.ts`
- `docs/known-gaps.md`

**Steps:**
1. **Maestro swap flow.** The waits at about lines 27–29 and 45–47, and the final `assertNotVisible`, run on the Feed, where your own Final Meal rows never show.
   - Before each check, tap the `You` tab, and make sure the Final Meal segment is showing.
   - Keep the patterns `'.*Ramen Special, .*'` and `'.*Chashu Bowl, .*'`. Check them against `SlotRow`'s accessibility label, and make sure the Honorable Mentions list can't match.
   - Check every selector against the app's source.
2. **Push fallback.** When Expo answers a chunk with 401 or 403 (a bad `EXPO_ACCESS_TOKEN`), don't re-send one message at a time. Mark the whole chunk as it was marked before the fallback existed: permanent, with a clear error.
   - Other non-429 4xx answers keep the one-by-one fallback.
   - Tests: 401 and 403 make exactly one request; a 400 still falls back.
3. **Forced sign-out.** When `SessionProvider` signs someone out because their account no longer exists (around line 172), also call `forgetAttestation(userId)`. Test it.
4. **e2e gaps.**
   - Add a test for the save confirm card (`Finish saving this dish?`): nothing is saved until `Save` is tapped, then the save exists.
   - In "a marker for a different action does not count, and is spent", assert the marker is gone from `sessionStorage`.
5. **Known gaps.** Remove the three lines this closes: the Maestro swap flow, the push fallback for 401/403, and the attestation mark. Keep the line about a signed-out visitor using a crafted link (accepted).
6. **Run:** mobile jest, `node --test` for the functions tests, web e2e, lint and typecheck.
7. **Commit:** `Fix the Phase 8a final-review leftovers`.

## Task 2: Formatting

1. Add a root `.prettierignore` covering build output, `node_modules`, the lockfile, `supabase/seed`, generated files (`database.types.ts` if it's generated) and `design/canvas`.
2. Add a root script `format:check` that runs `prettier --check` on code only: `apps/*/src`, `apps/*/app`, `apps/*/e2e`, `apps/mobile/.maestro`, `packages/*/src`, `scripts`, `supabase/functions` and `supabase/tests`, for ts, tsx, js, mjs, json and yaml. Leave markdown docs out: reflowing historical plans, specs and build logs adds noise and no value.
3. Run `prettier --write` with the same globs. Commit it alone as `Format code with Prettier (no behaviour change)`.
4. Add `pnpm format:check` to the CI `checks` job.
5. **Run:** `pnpm format:check`, `pnpm test`, lint, typecheck and the web build.
6. **Commit:** `Check formatting in CI`.

## Task 3: Part B preparation (docs only)

Josie approved this scope in chat on 2026-12-09. It turns Part B of `docs/superpowers/plans/2026-12-08-phase-8-launch.md` (Tasks 14–17 and the Decisions) into ready-to-follow runbooks, and drafts the store listings, so each account setup becomes a short session. No code changes.

**Files:**
- **Create:**
  - `docs/ops/stores.md`
  - `docs/ops/eas.md`
  - `docs/ops/vercel.md`
  - `docs/store/listing-draft.md`
- **Modify:**
  - `docs/ops/supabase.md` (link to the new runbooks)
  - `docs/needs-from-josie.md` (point rows 3–9 at their runbook sections)
  - `docs/known-gaps.md` (only if a gap is found)

**Runbooks.** Each one follows the same pattern:
- **Before you start:** what Josie needs to have ready, such as the account, two-factor and payment.
- **Steps:** numbered, each saying who does it ("Josie:" or "Claude:"). The steps name the console screens and menu paths at the level of detail that is stable, with no screenshots, and say "the console may word this differently". Every value is named, and where it goes: Supabase secrets, EAS environment variables, the Vercel project or the repo. Secret values are never written down, only their names.
- **How we check it worked:** a command or a visible result.
- **Values to record here:** a table with blank cells for the non-secret IDs, such as the Team ID, the Expo project ID, the fingerprints and the Play cloud project number. "Never secrets" is said once at the top.

The secret and variable names must match the code and `docs/ops/supabase.md` exactly. Use the existing names (grep the repo), for example `EAS_PROJECT_ID`, `APPLE_TEAM_ID`, `ANDROID_SHA256_CERT_FINGERPRINTS`, `PLAY_CLOUD_PROJECT_NUMBER`, `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_IOS_URL_SCHEME`, `SENTRY_DSN`, `APPLE_SIGN_IN`, `NEXT_PUBLIC_*`, `EXPO_ACCESS_TOKEN`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `APP_ATTEST_ENV` and `IOS_BUNDLE_ID`.

What each runbook covers:
- **`stores.md`** (Task 14 and the store side of Task 17):
  - **Apple:** enrolment as an individual (Decision 2); the App ID `app.finalmeal` with Sign in with Apple, App Attest, Associated Domains and Push; the APNs key handed to EAS; the Services ID and key for web Sign in with Apple; the private-relay email registration (needs row 9f); App Store Connect app record and TestFlight internal testers (Decision 3).
  - **Google:** the Play Console account; the app `app.finalmeal`; internal testing with up to 100 emails; the closed-test rule for personal accounts (12 testers for 14 days, before public release only); the Cloud project; Play Integrity linking; a service account with only the Play Integrity role; the OAuth clients (web, iOS, and Android with the upload and app-signing SHA-256).
  - Then the store forms Josie must answer: age rating, content and data-safety declarations, contact details. These point at the listing draft.
- **`eas.md`** (Task 14 Expo part and Task 17):
  - `eas init`, `eas credentials`, and the build profiles in `apps/mobile/eas.json`.
  - The environment variables per profile (development, preview, production) with where each value comes from.
  - `eas build --profile production` for both platforms, `eas submit` to TestFlight and Play internal testing.
  - Sentry source-map upload (`SENTRY_AUTH_TOKEN` as an EAS secret; see `docs/ops/sentry.md`).
  - How Josie installs from TestFlight and the Play testing link.
- **`vercel.md`** (Task 16):
  - The project for `apps/web` in the monorepo with pnpm.
  - The environment variables, read from `apps/web/.env.example` and the code.
  - The domain `finalmeal.app` with a `www` redirect, and the Cloudflare DNS records (Vercel shows the exact values).
  - The checks: Apple's AASA validator, Google's Digital Asset Links tester, the preview image fonts, and the `/privacy`, `/terms`, `/help` and `/delete-account` pages.
  - Re-checking OpenFreeMap's terms.

**Listing draft (`docs/store/listing-draft.md`).** Plain language, in the app's voice (read the spec's copy and the Welcome and onboarding copy for tone). Clearly marked as a draft for Josie. It contains:
- App name `Final Meal`, a subtitle (≤30 characters) and a promotional line (≤170).
- A description (≤4000) for both stores. Keep it short: the five-dish idea, Honorable Mentions, friends, the map, sharing by link, and private accounts.
- Keywords for Apple (≤100 characters, comma-separated).
- Category suggestions (Food & Drink primary, Social Networking secondary).
- Age-rating questionnaire answers with reasons. The app has user-generated content, reporting and blocking, and no gambling, violence or mature themes.
- Apple App Privacy ("nutrition label") answers and the Google Play Data safety answers, derived strictly from the Privacy Policy at `apps/web/src/app/privacy/page.tsx` and the code: what's collected, whether it's linked to the person, tracking (none), and deletion (in the app and at `/delete-account`).
- The support URL `https://finalmeal.app/help`, the privacy URL `https://finalmeal.app/privacy`, and the contact `hello@finalmeal.app`.
- A screenshot plan: which screens and the sizes each store requires (no images made now).

Every character limit is checked and the count is shown next to each field.

**Checks:**
- Every variable and secret name in the new docs appears in the code or in `docs/ops/supabase.md` (grep each one).
- No secret values, no personal email, no model names.
- Links between the docs resolve.

**Commit:** `Prepare the Part B runbooks and draft the store listings`.
