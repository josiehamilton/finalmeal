# Pre-launch work that needs no accounts

**Goal:** close the before-launch and Part B code gaps that need none of Josie's accounts, so Part B is mostly switching things on. Every change is off or invisible until its value is set, as in Phase 8a.

**Branch:** `claude/cool-knuth-zsvsi2` (from `main` at 0ebd220). **Spec:** `docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md`. **Sources:** `docs/known-gaps.md` ("Before public launch", "Phase 8 Part B: blocking App Store submission"), the Phase 8 plan (`2026-12-08-phase-8-launch.md`) Global Constraints, which still bind.

## Global Constraints

- All `CLAUDE.md` rules and the Phase 8 plan's Global Constraints apply. In particular:
  - Never commit `.env*` files, keys, `.p8` files, service-account JSON or signing files. Tests that need a key generate one at run time.
  - Logs never print tokens, keys, authorization codes, attestation objects or emails.
  - Supabase is codified: settings in `supabase/config.toml`, functions in `supabase/functions/`, each change recorded in `docs/ops/supabase.md` in the same commit. No new migrations are expected in this plan; if one turns out to be needed, it is new and timestamped after every existing one.
  - Change the spec in the same commit as the behaviour it describes.
  - No current location, ever. The only location use stays the optional "Use my current location" button on the home-city step.
- Account-gated behaviour is off by default: with no new secret or variable set, the app, web and functions behave exactly as on `main`.
- No new user-facing copy. Where a flow needs a message, reuse an existing `FriendlyCode` message.
- Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and the session line the controller gives.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` and the affected tests pass before each commit.

## Task 1: Approximate location for the home-city lookup

**Why:** the store privacy answers and Privacy Policy §4 ("doesn't keep it") assume the app never sends a precise position. Today `nearestCity` sends full-precision coordinates in a GET query string, and Android asks for fine location.

**Files:** `packages/api/src/cities.ts` (+ its unit test), `apps/mobile/src/components/CityPicker.tsx` (+ test if one exists), `apps/mobile/app.config.ts` (+ its test), `docs/store/listing-draft.md`, `docs/known-gaps.md`, the spec (§ onboarding step 5, line "or from the phone's current location"), `apps/web/src/app/privacy/page.tsx` §4 only if its wording no longer holds.

1. In `packages/api/src/cities.ts`, export `coarseCoordinate(value: number): number`: round to a 0.02° grid, `Math.round(value / 0.02) * 0.02`, returned with float noise removed (`Number(x.toFixed(2))`). `nearestCity` rounds both `lat` and `lng` with it before the RPC, so no caller can send a precise point. Tests: values on and between grid points, negatives (e.g. -123.1207 → -123.12, 49.2827 → 49.28, 49.291 → 49.3), the RPC receives the rounded values, non-finite input still returns null without a call.
2. In `CityPicker.tsx`, ask for `Location.Accuracy.Low` instead of `Balanced`.
3. In `apps/mobile/app.config.ts`:
   - Android: add `'android.permission.ACCESS_FINE_LOCATION'` to `blockedPermissions` (keep the AD_ID entry), so the manifest asks only for approximate location.
   - iOS: `infoPlist.NSLocationDefaultAccuracyReduced = true`, so iPhone gives approximate location by default.
   - Tests assert both.
   - Run `expo prebuild --clean --no-install` for Android (the CI prebuild job does the same) and confirm the merged `AndroidManifest.xml` has `ACCESS_COARSE_LOCATION` and has `ACCESS_FINE_LOCATION` removed (`tools:node="remove"`). Report what you saw.
4. Docs:
   - `docs/store/listing-draft.md`, Google Data safety: Precise location → **No**; Approximate location → **Yes**, not shared, optional, App functionality, processed ephemerally for the lookup and kept as the home city (confirm in the console). Apple: Coarse Location stays; the Precise "No" note no longer depends on a fix.
   - `docs/known-gaps.md`: remove the "nearest-city lookup sends full-precision coordinates" line under "Before public launch", and in the "App review sign-in" line drop "and the location fix below".
   - Spec: after "or from the phone's current location", add: "(approximate only: the app asks for approximate location, and rounds it to about 2 km before looking up the nearest city)".
   - Privacy Policy §4: read it; change nothing unless it now says something false. If you change it, say so in the report.

## Task 2: Operator command for email deletion requests

**Why:** the deletion page promises deletion within 30 days for people who email `hello@finalmeal.app`; today the only route needs the person's own sign-in code (known-gaps, Phase 8 Part B line "an operator command for email deletion requests").

**Files:** `scripts/moderation.mjs`, `scripts/moderation.test.mjs`, `supabase/functions/_shared/account-deletion.ts` (reuse only; change it only if an export is missing), `docs/ops/supabase.md` ("Email deletion requests"), `docs/known-gaps.md`.

1. New command: `pnpm mod -- delete-account <email> [--confirm]`. Add it to `USAGE` and the header comment.
   - Without `--confirm` it is a dry run: it prints the account it would delete (`@username`, the account's creation date, its pick count and how many storage files it would remove) and `Run again with --confirm to delete.`. Never print the email back.
   - With `--confirm` it deletes: storage files, then the auth user, then a second storage sweep (best effort), exactly as `handleDeleteAccount` does, reusing `removeUserFiles` and `deleteAuthUser` from `account-deletion.ts` (Node imports the `.ts` file the same way `scripts/account-deletion.test.mjs` does). It prints `Deleted @username.`.
   - No matching account: `No account with that email.` and exit code 1. Email matching is case-insensitive (`lower(email) = lower($1)` on `auth.users`).
   - It is a write command: against a database that is not on this machine it needs `--remote`, like `flag`.
2. It needs the API URL and service key as well as `DATABASE_URL`: locally from `supabase status -o json` (`API_URL`, `SERVICE_ROLE_KEY`), remotely from `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the environment. A missing value is a clear error naming the variable, never printing a value.
3. Tests (Node, with fakes for SQL and fetch): parsing (email required, `--confirm`, `--remote`), dry run prints no email and deletes nothing, confirm calls the storage sweep, auth delete and second sweep in order, a second-sweep failure still reports success, no-account exit, the remote guard.
4. One local check against the stack (`pnpm db:start`, `pnpm env:local`): sign up a throwaway account with the Mailpit code helper or an existing integration helper, run the dry run and the confirmed delete, and show that the account is gone. Report the commands and output (no emails in the report).
5. Docs: rewrite "Email deletion requests" in `docs/ops/supabase.md` to use the command (check the sender owns the address by replying from it, then dry run, then `--confirm`, then reply to the person); remove the known-gaps line.

## Task 3: Configuration hygiene before Part B

**Files:** `supabase/config.toml`, `docs/ops/supabase.md`, `apps/mobile/app.config.ts` (+ test), `docs/ops/stores.md`, `docs/known-gaps.md`.

1. **Auth providers from the environment.** Make `[auth.external.apple]` and `[auth.external.google]` `enabled` and the Apple `client_id` come from the environment, so `supabase config push` from a shell with the production values set enables them, and the local stack (variables unset) keeps them off.
   - Use `env(...)` substitution: `enabled = "env(SUPABASE_AUTH_EXTERNAL_APPLE_ENABLED)"`, `enabled = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED)"`, `client_id = "env(SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID)"`.
   - **Verify with the pinned CLI** that a boolean accepts `env(...)` and what an unset variable does: `pnpm db:stop && pnpm db:start` must still start, with both providers off, both with the variables unset and with `…_ENABLED=false`. Also check `pnpm env:local` (or whatever writes the local env) does not need to change. If the CLI refuses `env()` for booleans or an unset variable breaks the local start, keep `enabled = false`, and instead add a clearly marked comment block plus a `docs/ops/supabase.md` step: "after every `supabase config push`, re-enable Apple and Google in the dashboard, or push with a temporary copy of config.toml" — and say so in the report. Do not guess; report the CLI output.
   - Record the new variables in `docs/ops/supabase.md` (secrets/variables list and step 10) and point `docs/ops/stores.md` A5 and G5 at them, replacing their current warning. Update or remove the known-gaps line "Auth providers bypass `config.toml`" to match what was done.
2. **Export compliance.** In `apps/mobile/app.config.ts` set `ios.config.usesNonExemptEncryption = false` (the app uses only standard HTTPS), with a test. Remove the known-gaps line and update the export-compliance row in `docs/ops/stores.md` ("answered by the build; nothing to do per upload, confirm on the first upload").
3. **Two leftover doc fixes:** remove the blank line that splits the list under "Phase 8 Part B: blocking App Store submission" in `docs/known-gaps.md`; in `docs/ops/stores.md` "How we check Google", replace "the service account has one role" so it agrees with G4 (no roles unless the console requires one).

## Task 4: Revoke Apple tokens when an account is deleted (server)

**Why:** App Store rule: an app with Sign in with Apple must revoke the person's Apple tokens on account deletion (known-gaps, "Revoke the Apple token when an account is deleted").

**Files:** new `supabase/functions/_shared/apple-revoke.ts`, `supabase/functions/_shared/account-deletion.ts`, `supabase/functions/delete-account/index.ts`, new `scripts/apple-revoke.test.mjs`, `scripts/account-deletion.test.mjs`, `docs/ops/supabase.md`, `docs/ops/stores.md`, spec (the account-deletion text in §4/§7 wherever deletion is described).

1. `apple-revoke.ts` (no Deno APIs, so Node can test it; WebCrypto only):
   - `appleClientSecret({ teamId, keyId, privateKeyPem, clientId, nowSeconds })`: an ES256 JWT with header `{ alg: 'ES256', kid: keyId }` and claims `iss = teamId`, `iat = nowSeconds`, `exp = nowSeconds + 300`, `aud = 'https://appleid.apple.com'`, `sub = clientId`. Import the PKCS#8 PEM with `crypto.subtle.importKey('pkcs8', …, { name: 'ECDSA', namedCurve: 'P-256' })`; WebCrypto's ECDSA signature is already the raw `r||s` form JOSE wants. Generating it per request means no 6-month expiry for this secret.
   - `revokeAppleAuthorization(deps, { authorizationCode, clientId, clientSecret })`: POST `https://appleid.apple.com/auth/token` (form body: `client_id`, `client_secret`, `code`, `grant_type=authorization_code`), take `refresh_token` (fall back to `access_token` with `token_type_hint=access_token`), then POST `https://appleid.apple.com/auth/revoke` (`client_id`, `client_secret`, `token`, `token_type_hint`). Returns `'revoked'` or `{ failed: <stage>:<status> }`. Never throws for an HTTP error; logs nothing itself.
2. `handleDeleteAccount` reads an optional JSON body `{ appleAuthorizationCode?: string }` (a missing or unreadable body is the same as none). After the fresh-sign-in check and **before** the storage sweep:
   - with a code and Apple configured (`APPLE_TEAM_ID`, `APPLE_SIGN_IN_KEY_ID`, `APPLE_SIGN_IN_PRIVATE_KEY`; client id `IOS_BUNDLE_ID`, already a secret, defaulting to `app.finalmeal`): revoke. A failure logs `apple revoke failed: <stage> <status>` and deletion continues (an Apple outage must not stop someone deleting their account);
   - with a code and Apple not configured: log `apple revoke skipped: not configured` and continue;
   - with no code: unchanged behaviour.
   - The code, secret, JWT and tokens are never logged. `index.ts` passes the new env values in.
3. Tests: generate a P-256 key pair at test time, check the JWT header and claims and verify the signature with the public key; token exchange and revoke requests carry the right form fields; refresh vs access token fallback; each failure stage; the handler revokes before deleting, continues on failure, skips when unconfigured, ignores a bad body, and never logs the code.
4. Docs: `docs/ops/supabase.md` secrets list gets `APPLE_SIGN_IN_KEY_ID` and `APPLE_SIGN_IN_PRIVATE_KEY` (the Sign in with Apple key's contents; set with `supabase secrets set --env-file`, never in chat); `docs/ops/stores.md` A-steps say where the key comes from (the same Sign in with Apple key used for the web client secret). Spec: deletion also revokes the person's Apple sign-in when they signed in with Apple on an iPhone. known-gaps: replace the "Revoke the Apple token" line with what remains (Task 5's limits).

## Task 5: The app asks Apple for a fresh code when an Apple account is deleted

**Files:** `packages/api/src/account.ts` (+ test), `apps/mobile/app/(app)/settings/delete-account.tsx`, `apps/mobile/src/screens/delete-account.test.tsx`, possibly `apps/mobile/src/lib/social-sign-in.ts` (a small exported helper), spec, `docs/known-gaps.md`.

1. `deleteMyAccount(client, options?: { appleAuthorizationCode?: string })` sends `{ appleAuthorizationCode }` as the function's JSON body when given (unchanged request otherwise). Test both.
2. In the delete flow, after the person confirms `Delete` in the existing alert and before calling `deleteMyAccount`: if the account signed in with Apple (the session user's `app_metadata.providers` includes `apple`, or `app_metadata.provider === 'apple'`), the phone is an iPhone and Apple sign-in is available in this build (`extra.appleSignIn` and `AppleAuthentication.isAvailableAsync()`), open the Apple sheet (`AppleAuthentication.signInAsync` with no scopes) and pass its `authorizationCode`.
   - Cancelling the sheet (`ERR_REQUEST_CANCELED`) stops: nothing is deleted, the screen goes back to its idle state, no message (as with sign-in).
   - Any other Apple error, or no code returned, deletes without revocation (the server logs nothing about it; this is the documented limit), so nobody is stuck unable to delete.
   - Any other account, Android, or a build without Apple sign-in: unchanged.
   - No new copy.
3. Tests (Jest, Apple module mocked): Apple account on iPhone passes the code; cancel deletes nothing and resets; other error deletes without a code; email account and Android never open the sheet.
4. Spec and known-gaps: deletion revokes Apple sign-in for accounts deleted from an iPhone; the remaining limits go to known-gaps under "Phase 8 Part B: blocking App Store submission" only if Apple's rule is still unmet, otherwise under "Before public launch": an Apple account deleted from Android, or a web Apple sign-in grant (issued to the web Services ID, not the app), is not revoked.

## Done means

All five tasks reviewed, one whole-branch review on Opus with its fixes, CI green, then Josie decides on the merge. Device checks (the approximate-location prompt on iPhone and Pixel, the Apple sheet at deletion) go into the README's Phase 8a device checklist as "pending an idle Mac"; Task 5's builder adds those lines.
