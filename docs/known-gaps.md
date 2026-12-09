# Known gaps and carry-forward

Things that are deliberately unfinished or must be revisited, with the phase that has to close each. Phases are those in the design spec (`docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md`). Remove an item here when it is done. Row-level security details are in `docs/ops/supabase.md`.

## Phase 2 carry-forward

Each item names the phase that closes it.

- **Closes before the Phase 2 merge:** device verification of Phase 2 on the iPhone 17 and Pixel 10 (plan Task 6 Step 4, Task 9 Steps 1–2) is pending on Josie's Mac. The checklist is in `README.md` ("Device checklist (pending Mac)").
- **Phase 8:** the auth server answers a wrong code and an expired code the same way, so the "That code has expired…" copy never shows; people see "That code didn’t work…" either way. Revisit with the production auth server.
- **Phase 3:** the integration tests leave their sign-up people behind in the local database. Run `pnpm db:reset` afterwards (see `README.md`). A cleanup step in the test run would remove the need; add it when Phase 3 adds more integration tests.
- **Hidden until their phase** (nothing is built yet, so nothing is shown): the Settings row Remove ads (when the paid tier exists, after Phase 8).
- **Remaining (after Phase 8 Task 3):** pushes go only to people with a live session, but the check is per person, not per device: a token is not bound to a session, so a signed-in person's other, signed-out phone still gets pushes. With no `[auth.sessions]` timebox, `not_after` is always null, so "live" means a session row exists (sign-out deletes it); an expired refresh token is not covered. Fix by binding each token to a session or clearing tokens from an auth hook.
- **Phase 8:** push is wired but switched off (`apps/mobile/src/lib/push.ts`): it turns on when `EAS_PROJECT_ID` is set at build time. When the Expo account exists, test registration and sign-out on a development build (never run on a device yet).
- **Phase 8:** verify, on the first production deploy, that the remote `avatars` and `pick-photos` buckets really are created. `supabase config push` may not create buckets from `[storage.buckets.*]`; if it does not, run `supabase seed buckets --linked`.
- **Phase 3:** `cities` has no `created_at` / `updated_at` columns (it is reference data written only by the import script), although spec section 4 says every table has them. Add them if a later phase needs to know when a city changed; otherwise note the exception in the spec.

## Phase 8 Task 5 carry-forward: app links

- **Android link filter is wider than iOS:** the verified filter uses `pathPrefix '/l/'`, so `/l/<slug>/preview` (the preview image) can also open the app on Android, while the Apple file keeps it on the web. Narrow it if that shows up in practice.
- **`?view=map` is dropped on a tapped list link:** the pending-link and deep-link routes use `usePathname()`, which has no query, so the phone opens the list view.
- **`.well-known` values are fixed at web build time:** the routes are `force-static`, so `APPLE_TEAM_ID` and `ANDROID_SHA256_CERT_FINGERPRINTS` must be set in the production web build (see the README, "Development builds on the Mac") or the placeholders are published.

## Phase 3 carry-forward: places

- **Decision (Phase 5):** a custom spot flagged `no_fixed_address` (food trucks, pop-ups) is never geocoded and has no map pin; it still appears in lists. A spot still at `location_precision = 'city'` (waiting, not found or failed) is never pinned either.
- **Phase 8:** Josie chooses a production geocoder (the Geoapify adapter is built but off), the `GEOCODER` / `GEOAPIFY_API_KEY` secrets are set, and the schedules are on (`pnpm schedules -- --remote on`; the `geocode-places` job is built, Phase 8 Task 3). Until then every custom spot in production stays on its city's point and has no pin.
- **Later:** merge custom places into Overture ones when the same restaurant exists in both (the only exact name collision with the real seed is Kin Kao: the canvas one on Main St and Overture's at 903 Commercial Dr; there is no Overture Marutama), and merge Overture's own duplicates (82 same-name pairs within about 50 m in Vancouver).
- **Phase 8:** closed places stay in the table (with `closed_at`) so a re-import can mark closures; nothing yet hides picks at a place that closed.

## Phase 3 carry-forward: dishes and picks

- **Later:** a merged dish (`dishes.merged_into_id`) is refused by `add_pick` with `place_not_found` rather than followed to its target; follow the merge when dish merging is built.
- **Later:** the notifications cursor is the timestamp alone (`get_my_notifications` pages with `created_at < before`). Two notifications for one person with exactly the same `created_at` that straddle a page boundary would lose the second. Each transaction writes at most one notifying activity per recipient today, so it is unlikely; add an id tiebreak (`before` plus `beforeId`) in a database round if that changes.
- **Phase 4 (screens):** Nearby is offset-paged over a live ranking, so a later page can repeat a card; the screen removes repeats with `appendUniqueByKey` (`@finalmeal/core`) and keeps advancing by `nextOffset`.

## Later phases: Phase 4 leftovers

- **Later:** a people list behind "On n Final Meals" (the row is not tappable yet); milestone ("Your Pork Gyro is now on 8 Final Meals") and invite ("joined from your invite") notifications; a Trending tab on the Feed.

## Later: Phase 5 leftovers

- **Later:** a dish page behind dish search (today a dish opens one pick of it, or the map).

## Later: Phase 7 leftovers

- **Later:** an admin dashboard for reports (today `pnpm mod`, no email on new reports until Phase 8).
- **Later:** owner self-disclosure (an "I own or work at a restaurant" setting); today people can report `Owner or staff, not disclosed`.
- **Later:** Muted words (on the Privacy board in the first design, not in the spec; not built and hidden).
- **Later:** a zip of dish photos in Download my data (today photos are links).

## Later: Phase 6 leftovers

- Story-image sharing (ShareImage, ShareCard).
- Share a pick or a profile by link.
- The `updated …` line on a list only follows picks still in it, so removing a pick doesn't move it and can make it look older (needs a per-owner 'picks changed' time).

## Phase 8: launch

- Set `NEXT_PUBLIC_LINK_ORIGIN=https://finalmeal.app` on Vercel and the app's build (the code default is already finalmeal.app).
- Web Apple / Google sign-in is built and off by default (`NEXT_PUBLIC_AUTH_PROVIDERS`); what remains is the Part B setup (provider accounts, Supabase provider settings and redirect list, then the variable on Vercel). The App Store / Google Play buttons are still not in the web sign-up sheet.
- Verify OG font files are traced into the deployed bundle (output file tracing): `apps/web/src/lib/og-fonts.ts` resolves the `@expo-google-fonts/*` TTFs at run time. If a deploy misses them, the preview image falls back to the default font instead of failing, but it would no longer match the brand.
- Set `GEOCODER` (and the provider key) in production once Josie chooses a provider; until then custom spots stay off the map.
- Receipts that were claimed but whose check threw are never read again (`checked_at` is already set); a `DeviceNotRegistered` on the next send still catches that token.
- `KeyboardAvoider` (apps/mobile) adds `StatusBar.currentHeight` on Android to match `measureInWindow`. Verify it on real devices with cutouts, a hidden status bar and landscape; add an Android-platform unit test and an unmount listener-removal assertion.
- iOS keyboard padding jumps instead of easing; consider animating it with the keyboard's duration.

- Replace the placeholder skull icon and splash with Josie's final designs (re-run `pnpm brand:assets` from new source art).
- Native map follow-ups (Phase 8 Task 7 moved the app's maps to `@maplibre/maplibre-react-native`; the WebView, the jsDelivr load and the duplicated recolour rules are gone): the selected pin is drawn last (on top) in principle, but whether both platforms honour marker order is a device check; Discover still renders one `Marker` per loaded pin with no cap, so a very dense city may need clustering; the device checks (pins, attribution button, insets, fit zoom, the region on first load, scroll lock in embedded maps) are pending an idle Mac.
- Check OpenFreeMap's terms and capacity before launch; self-hosted Protomaps is the fallback (spec §7).
- Verify the splash background colour on real devices.
- Work through the production configuration checklist in `docs/ops/supabase.md` ("Before the first production push").
- Run `pnpm db:import-cities` once against the production database (see "Cities" in `docs/ops/supabase.md`).
- **Phase 8 Part B:** an operator command for email deletion requests (e.g. `pnpm mod -- delete-account <email>`) that runs the same Storage sweep and auth deletion as the `delete-account` Edge Function, without the person's own code. The deletion page promises this within 30 days; until it exists the only route is the Edge Function, which needs the person's own sign-in code. Runbook: "Email deletion requests" in `docs/ops/supabase.md`.
- **Phase 8 Part B:** turning on the production geocoder (needs row 32) must add it to the Privacy Policy's list of services that process data.
- **Phase 8 Part B:** support mail to hello@finalmeal.app goes through Cloudflare Email Routing.
- **Phase 8:** the Privacy Policy, Terms, Help and deletion page text is a draft awaiting Josie's approval (Decision 8); it is not legal advice and has not been reviewed by a lawyer.
- Settings, Sign-in method shows the account's first provider (`app_metadata.provider`), so an email account later linked through Apple or Google still reads `Email`.
- `forget_push_tokens` can, rarely, delete a token that was registered again after its push ticket was sent (Phase 8 Task 2); the phone registers it again on its next launch.
- If `getSession()` throws right after a successful Apple sign-in, Apple's one-time name can be lost (Phase 8 Task 8). Nothing private is kept; the name step is just blank.
- The offline cache's fire-and-forget save can land in the few milliseconds after the cache is cleared (Phase 8 Task 11).
- The App Attest and Play Integrity checks, and the real Apple and Google sign-in, stay off until the Part B accounts exist. Until then device attestation records `unsupported` at each launch (up to 10 a day), and nobody becomes trusted in production.
- A signed-out visitor who opens a crafted `/join?do=follow.…` link and then signs in by email finishes that follow without a confirm card (the confirm card only covers people who are already signed in). Accepted for now; revisit before public launch (Phase 8a final review).

## Phase 8 Part B: blocking App Store submission

- **Revoke the Apple token when an account is deleted.** Apple requires an app that offers Sign in with Apple to revoke the person's Apple tokens on account deletion, and nothing does yet. Plan: at deletion time the app asks the Apple sheet for a fresh `authorizationCode` and sends it to `delete-account`, which exchanges it at Apple and revokes the token with the Apple client secret (the same key as `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET`). Needs the Part B Apple key.
- **Apple guideline 1.2 (user-generated content).** Apple asks for a way to filter objectionable material and a zero-tolerance clause in the Terms. Today there is reporting, blocking, trust levels and `pnpm mod`, but no filter before something is posted. Decide before App Store submission.
- **Part B EAS build values:** the Part B build variables are `EAS_PROJECT_ID`, `PLAY_CLOUD_PROJECT_NUMBER`, `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_IOS_URL_SCHEME`, `SENTRY_DSN` and `APPLE_SIGN_IN=on`. The Apple button stays hidden without the last one.
- **App review sign-in (found while drafting the store listings).** Apple and Google reviewers need a way to sign in, and Final Meal signs in with an email code, Apple or Google, so there is no fixed password to give them. Needs Josie's decision before public submission (not before TestFlight or Play internal testing); see `docs/store/listing-draft.md`, "App review access". Timing: on a new personal Play account the closed test (12 testers, 14 days) comes before public release, and closed tracks are reviewed, so this and the location fix below must be ready when the closed test starts.

- **Auth providers bypass `config.toml` (Part B, Task 15).** `docs/ops/supabase.md` step 10 sets the Apple and Google client IDs on the hosted provider page, while `config.toml` has the providers `enabled = false` and the Apple `client_id` empty, so a later `supabase config push` would switch sign-in off in production. Make provider `enabled` and the Apple `client_id` env-driven in `config.toml` (`env(...)`); until then never run `supabase config push` without checking the providers afterwards.

## Phase 8 Part B: operations

- **Apple's Sign in with Apple secret expires.** The secret behind `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET` is made from Apple's key and lasts at most 6 months (confirm in the console); sign-in with Apple on the web stops when it lapses. Record the expiry date in `docs/ops/stores.md` and renew it before then.

## Before public launch

Decision 15 of the Phase 8 plan: not needed for testers, needed before the stores are public.

- Set Apple's encryption flag (`ios.config.usesNonExemptEncryption`, false) in `apps/mobile/app.config.ts`, so App Store Connect stops asking the export-compliance question for every build (the app uses only standard HTTPS).
- The Play closed test: a new personal Play account must run a closed test with at least 12 testers for 14 days before public release. Closed tracks are reviewed (Data safety, content rating and App access), so start it at least 14 days before the planned public release.
- The nearest-city lookup sends full-precision coordinates in a GET query string, which API logs may keep. Round them on the device or switch the call to POST before launch, so the Privacy Policy section 4 wording and the store answers hold. Rounding to 2 decimal places satisfies Apple's coarse location only. For Google to count it as approximate, round to an area of at least 3 km² (about 0.02 degrees) and block the Android `ACCESS_FINE_LOCATION` permission; otherwise keep declaring precise location (processed ephemerally) on Google, as the listing draft does.
- App Store and Google Play buttons on the web sign-up sheet, and `Open in app` trying the app first.
- Over-the-air updates.
- A confirmation email after deleting an account.
- Stripping photo metadata (EXIF) on the server with Storage image transforms. The app re-encodes dish photos (`preparePickPhoto`), but a modified client could upload a JPEG with its own metadata (it would only expose the uploader's own data).
- Remembering the exact onboarding step. Today `routeFor` infers it from the profile: someone who quit on the photo step resumes at the first-pick step, and someone whose finish call failed after the pick saved sees the first-pick intro again.
- Caching the preview image at the CDN.
- Batched counts: make `dish_stats` materialised and precompute Discover counts. Measured on 30 000 places and 180 000 picks: a city-sized pan about 5 ms, a 300-place pan about 270 ms, but the world view about 2.8 s and a name search matching tens of thousands of dishes about 4.7 s. Fine for testers.
- The worldwide places import (`DATABASE_URL=<direct connection string> pnpm db:import-places -- --upsert --all`) and a monthly refresh, by hand until then (Overture keeps only the last two monthly releases online, so a missed run means re-importing from a newer release).
- Phone step-up checks for flagged accounts, once an SMS provider is chosen (today flagged people aren't told and are cleared by hand with `pnpm mod`).
- `picks_select_visible` calls `private.can_see` per row, so a whole-table anonymous count (`getFoundationStats`) checks every pick; revisit before any public screen counts all picks at scale.

## Merging places-overture and phase-6-sharing (done 2026-12-07)

Merged on `phase-6-sharing` before it went to `main`: the web footer credits Overture, spec section 8 item 4 keeps both texts, and the Skewers test lookup adds `and source = 'custom'`. Still true for production: on any database not rebuilt with `db reset`, apply migrations with `--include-all` (Phase 6 migrations `20261126...` sort before `20261205090000`).
