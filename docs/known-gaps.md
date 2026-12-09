# Known gaps and carry-forward

Things that are deliberately unfinished or must be revisited, with the phase that has to close each. Phases are those in the design spec (`docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md`). Remove an item here when it is done. Row-level security details are in `docs/ops/supabase.md`.

## Phase 2 carry-forward

Each item names the phase that closes it.

- **Closes before the Phase 2 merge:** device verification of Phase 2 on the iPhone 17 and Pixel 10 (plan Task 6 Step 4, Task 9 Steps 1–2) is pending on Josie's Mac. The checklist is in `README.md` ("Device checklist (pending Mac)").
- **Phase 8:** the auth server answers a wrong code and an expired code the same way, so the "That code has expired…" copy never shows; people see "That code didn’t work…" either way. Revisit with the production auth server.
- **Phase 3:** the integration tests leave their sign-up people behind in the local database. Run `pnpm db:reset` afterwards (see `README.md`). A cleanup step in the test run would remove the need; add it when Phase 3 adds more integration tests.
- **Phase 8:** the mobile sign-up end-to-end test with Maestro (spec section 10) was not built in Phase 2; it needs the development builds. Web end-to-end runs in Playwright already.
- **Phase 8:** offline cache of the last-seen profile (spec 5.6). Today the You tab shows the friendly error with Try again when the profile cannot be loaded.
- **Hidden until their phase** (nothing is built yet, so nothing is shown): the Privacy Policy link (Phase 8); the Settings row Remove ads (when the paid tier exists, after Phase 8), Help and Terms (Phase 8).
- **Remaining (after Phase 8 Task 3):** pushes go only to people with a live session, but the check is per person, not per device: a token is not bound to a session, so a signed-in person's other, signed-out phone still gets pushes. With no `[auth.sessions]` timebox, `not_after` is always null, so "live" means a session row exists (sign-out deletes it); an expired refresh token is not covered. Fix by binding each token to a session or clearing tokens from an auth hook.
- **Phase 8:** push is wired but switched off (`apps/mobile/src/lib/push.ts`): it needs `extra.eas.projectId` in the app config. When the Expo account exists, also add the `expo-notifications` config plugin and an Android notification channel, and test registration and sign-out on a development build (never run on a device yet).
- **Phase 8:** verify, on the first production deploy, that the remote `avatars` and `pick-photos` buckets really are created. `supabase config push` may not create buckets from `[storage.buckets.*]`; if it does not, run `supabase seed buckets --linked`.
- **Phase 3:** `cities` has no `created_at` / `updated_at` columns (it is reference data written only by the import script), although spec section 4 says every table has them. Add them if a later phase needs to know when a city changed; otherwise note the exception in the spec.

## Phase 8 Task 5 carry-forward: app links

- **Android link filter is wider than iOS:** the verified filter uses `pathPrefix '/l/'`, so `/l/<slug>/preview` (the preview image) can also open the app on Android, while the Apple file keeps it on the web. Narrow it if that shows up in practice.
- **`?view=map` is dropped on a tapped list link:** the pending-link and deep-link routes use `usePathname()`, which has no query, so the phone opens the list view.
- **`.well-known` values are fixed at web build time:** the routes are `force-static`, so `APPLE_TEAM_ID` and `ANDROID_SHA256_CERT_FINGERPRINTS` must be set in the production web build (see the README, "Development builds on the Mac") or the placeholders are published.

## Phase 3 carry-forward: places

- **Closed (2026-12-05):** the real Metro Vancouver extract is generated from Overture Maps (no account or token), not Foursquare. Regenerate it with `pnpm db:import-places -- --bbox vancouver` (see "Places" in `docs/ops/supabase.md`).
- **Decision (Phase 5):** a custom spot flagged `no_fixed_address` (food trucks, pop-ups) is never geocoded and has no map pin; it still appears in lists. A spot still at `location_precision = 'city'` (waiting, not found or failed) is never pinned either.
- **Phase 8:** Josie chooses a production geocoder (the Geoapify adapter is built but off), the `GEOCODER` / `GEOAPIFY_API_KEY` secrets are set, and the schedules are on (`pnpm schedules -- --remote on`; the `geocode-places` job is built, Phase 8 Task 3). Until then every custom spot in production stays on its city's point and has no pin.
- **Later:** merge custom places into Overture ones when the same restaurant exists in both (the only exact name collision with the real seed is Kin Kao: the canvas one on Main St and Overture's at 903 Commercial Dr; there is no Overture Marutama), and merge Overture's own duplicates (82 same-name pairs within about 50 m in Vancouver).
- **Closed (Phase 8, Task 1):** places a later Overture release no longer has are closed after a successful `--upsert` (`last_seen_release`, `mark_missing_places_closed`; see "Places" in `docs/ops/supabase.md`).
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

- Device attestation: until real App Attest / Play Integrity tokens are sent, every app launch records an `unsupported` attestation (up to 10 a day). Real tokens replace this.
- `picks_select_visible` calls `private.can_see` per row, so a whole-table anon count (`getFoundationStats`) checks every pick; revisit before any public screen counts all picks at scale.
- Set `NEXT_PUBLIC_LINK_ORIGIN=https://finalmeal.app` on Vercel and the app's build (the code default is already finalmeal.app).
- `Open in app` on the web opens the sign-up sheet; once the app is in the stores it should try the app first.
- Web Apple / Google sign-in is built and off by default (`NEXT_PUBLIC_AUTH_PROVIDERS`); what remains is the Part B setup (provider accounts, Supabase provider settings and redirect list, then the variable on Vercel). The App Store / Google Play buttons are still not in the web sign-up sheet.
- Cache the preview image at the CDN if crawlers load it heavily.
- Verify OG font files are traced into the deployed bundle (output file tracing): `apps/web/src/lib/og-fonts.ts` resolves the `@expo-google-fonts/*` TTFs at run time. If a deploy misses them, the preview image falls back to the default font instead of failing, but it would no longer match the brand.
- Universal Links and App Links: set `ios.bundleIdentifier`, `ios.associatedDomains: ['applinks:<domain>']`, `android.package` and an `intentFilters` entry with `autoVerify` for `https://<domain>/l/*` in `app.config.ts`; put the real Team ID, bundle ID, package name and signing SHA-256 in the web's `.well-known` files; test on development builds.
- A list link opened while signed out goes to Welcome; after sign-in, return to the list.
- **Closed (Phase 8, Task 3):** `geocode-places` and `push-dispatch` run on pg_cron once `pnpm schedules -- on` has set the Vault secrets (`docs/ops/supabase.md`, "Schedules"). Off by default; `pnpm geocode` still works by hand.
- Set `GEOCODER` (and the provider key) in production once Josie chooses a provider; until then custom spots stay off the map.
- Receipts that were claimed but whose check threw are never read again (`checked_at` is already set); a `DeviceNotRegistered` on the next send still catches that token.
- **Closed (Phase 8, Task 3):** `push-dispatch` is scheduled, rows stuck in `sending` are claimed again after 10 minutes, retries wait 2^attempts minutes and fail after 3 attempts, pushes go only to people with a live session, and old queue rows are pruned daily (`run_cleanup`).
- `KeyboardAvoider` (apps/mobile) adds `StatusBar.currentHeight` on Android to match `measureInWindow`. Verify it on real devices with cutouts, a hidden status bar and landscape; add an Android-platform unit test and an unmount listener-removal assertion.
- iOS keyboard padding jumps instead of easing; consider animating it with the keyboard's duration.

- Replace the placeholder skull icon and splash with Josie's final designs (re-run `pnpm brand:assets` from new source art).
- Use development builds instead of Expo Go.
- Native map follow-ups (Phase 8 Task 7 moved the app's maps to `@maplibre/maplibre-react-native`; the WebView, the jsDelivr load and the duplicated recolour rules are gone): the selected pin is drawn last (on top) in principle, but whether both platforms honour marker order is a device check; Discover still renders one `Marker` per loaded pin with no cap, so a very dense city may need clustering; the device checks (pins, attribution button, insets, fit zoom, the region on first load, scroll lock in embedded maps) are pending an idle Mac.
- Check OpenFreeMap's terms and capacity before launch; self-hosted Protomaps is the fallback (spec §7).
- Verify the splash background colour on real devices.
- Work through the production configuration checklist in `docs/ops/supabase.md` ("Before the first production push").
- Run `pnpm db:import-cities` once against the production database (see "Cities" in `docs/ops/supabase.md`).
- Run the global places import in prod: `DATABASE_URL=<direct connection string> pnpm db:import-places -- --upsert --all` (see "Places" in `docs/ops/supabase.md`).
- Refresh the places import monthly in production (a schedule, or by hand). Overture keeps only the last two monthly releases online, so a missed run means re-importing from a newer release.
- **Phase 8:** real device attestation (App Attest, Play Integrity) on development builds; set `ATTESTATION_VERIFIER` for the hosted stack. Until it ships, hosted stacks use the `none` verifier, so nobody becomes trusted and trusted-only counts stay at zero in production.
- **Phase 8:** phone step-up verification for flagged accounts once an SMS provider is chosen (today flagged people aren't told and are cleared by hand with `pnpm mod`).
- **Phase 8:** make `dish_stats` materialised and precompute Discover counts before launch. Today both are live aggregates (Decision 14: counts stay live through Phase 7). Measured on 30 000 places and 180 000 picks: a city-sized pan about 5 ms, a 300-place pan about 270 ms, but the world view about 2.8 s and a name search matching tens of thousands of dishes about 4.7 s. Fine for the MVP.
- **Phase 8:** strip EXIF server-side with Storage image transforms. The app re-encodes dish photos (`preparePickPhoto`), but the server doesn't enforce it, so a modified client could upload a JPEG with its own metadata (it would only expose the uploader's own data).
- **Phase 8:** onboarding resume from a stored step. Today `routeFor` infers it from the profile: someone who quit on the photo step resumes at the first-pick step (the photo can still be added from Edit profile), and someone whose finish call failed after the pick saved sees the first-pick intro again (Skip for now still works).
- Google Play's public deletion page is built (`/delete-account`, Phase 8 Task 12).
- **Phase 8 Part B:** an operator command for email deletion requests (e.g. `pnpm mod -- delete-account <email>`) that runs the same Storage sweep and auth deletion as the `delete-account` Edge Function, without the person's own code. The deletion page promises this within 30 days; until it exists the only route is the Edge Function, which needs the person's own sign-in code. Runbook: "Email deletion requests" in `docs/ops/supabase.md`.
- **Phase 8 Part B:** turning on the production geocoder (needs row 32) must add it to the Privacy Policy's list of services that process data.
- **Phase 8 Part B:** support mail to hello@finalmeal.app goes through Cloudflare Email Routing.
- **Phase 8:** the Privacy Policy, Terms, Help and deletion page text is a draft awaiting Josie's approval (Decision 8); it is not legal advice and has not been reviewed by a lawyer.
- **Phase 8:** Email a confirmation when an account is deleted (needs the production email sender).
- Settings, Sign-in method shows the account's first provider (`app_metadata.provider`), so an email account later linked through Apple or Google still reads `Email`.

## Merging places-overture and phase-6-sharing (done 2026-12-07)

Merged on `phase-6-sharing` before it went to `main`: the web footer credits Overture, spec section 8 item 4 keeps both texts, and the Skewers test lookup adds `and source = 'custom'`. Still true for production: on any database not rebuilt with `db reset`, apply migrations with `--include-all` (Phase 6 migrations `20261126...` sort before `20261205090000`).
