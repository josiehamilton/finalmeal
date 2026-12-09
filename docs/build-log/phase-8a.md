# Phase 8a build log

Copied from the gitignored ledger (`.superpowers/sdd/2026-12-08-phase-8-launch/progress.md`) so a fresh session anywhere can see what was built and decided. Review packages, pre-flight tables and reports stay local and are not needed to continue. Part B (Tasks 14–18) continues in the same plan on branch `phase-8b-go-live`.

# SDD ledger — plan: docs/superpowers/plans/2026-12-08-phase-8-launch.md

Spec: docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md. Branch phase-8a-launch-ready from main 5a3e44c + plan commit. Cloud session.

## Rulings
- Ruling: Phase 8 is split into Part A (code, no accounts, phase-8a-launch-ready) and Part B (going live with Josie, phase-8b-go-live) — Part B needs accounts that don't exist yet and console steps that change — cost if wrong: one extra merge.

## Progress
Plan written (opus) and pushed; waiting for Josie's approval.
- Ruling: Josie's "Approved let's do it" (2026-12-08) = approval of the Phase 8 plan with all 16 Decisions at their defaults — cost if wrong: rework on any decision she later changes.
- Ruling: device steps (Tasks 5–8, 11–13) are pending an idle Mac (cloud session) — cost if wrong: none.
- Ruling: tasks run sequentially (shared local DB) — cost if wrong: slower wall-clock.
Pre-flight (opus): 55 rows (42 pair + 13 task), 39 problems P1–P39 (P11, P22, P35, P39 advisory); table + rulings in preflight.md. Every task dispatch points at its preflight rows.
- Ruling P1–P5 (T1, spec sync T1–T4): adopt the preflight's rulings — real test file names; a long-query test that can fail; indexable predicates; inject sql into the import script (seed untouched); each task updates spec §4/§6 for its new columns/tables and regenerates types — plan facts were wrong — cost if wrong: none.
- Ruling P6–P11 (T2/T3): cleanup covers skipped rows (coalesce(sent_at, created_at)); log sender truncates tokens; token fetch is deps.tokensFor implemented in index.ts; Task 3 asserts each cleanup count by key; trust.test.sql updated for the new record_attestation signature (T4); manual check uses a fresh user with a token and session; reuse isLocalHost — cost if wrong: none.
- Ruling P12–P16 (T4/T6): add reflect-metadata with @peculiar/x509; APP_ATTEST_ENV=development honoured only on a local stack (Decision 12); attestDevice returns the result string; SecureStore keys `attest.passed.<id>` / `attest.key.<id>`; the App Attest key is dropped once attestKeyAsync settles — cost if wrong: a developer build pointed at production never passes (Decision 12 says so).
- Ruling P17–P22 (T5): buildConfig(env) builder; LINK_DOMAIN is the host; .well-known changes go in app-links.ts (+ its test); pending link captured in (app)/_layout.tsx with one routeAfterSignIn helper; prebuild copy inside the repo at the same depth; add expo-system-ui (advisory, adopted) — cost if wrong: none.
- Ruling P21, P23–P25, P38 (T7): maplibre-react-native 11 API (Map, attribution/logo, Marker + lngLat); labels from the page's existing label text and a new MapPinMarker component; the unlisted WebView test support, mocks, scans and six screen tests are in scope; core depends on ui-tokens; no `fill-pattern: null`; "camera moves" = flyTo handle, fitOnFirstPins, fitKey — cost if wrong: none.
- Ruling P26–P29 (T8): Welcome routes itself after a provider sign-in; Apple's given/family names go to the name step's two fields as route params; add a `light` PrimaryButton variant and the provider icons per the Welcome board; sign_in_failed copy in friendly.ts with its test — cost if wrong: a style tweak.
- Ruling P30–P31 (T9): the callback is a client page (session lives in localStorage) and the web client uses flowType 'pkce'; reuse safeNext from pending-action.ts; JoinFlow/ListBody/SignupSheet in scope; providers turned on in e2e by a third dev server — cost if wrong: none.
- Ruling P32 (T10): instrumentation files in apps/web/src/ — cost if wrong: none.
- Ruling P33, P35 (T11): SessionProvider falls back to the cached profile so an offline launch doesn't stop at Welcome; one shared cached-load hook; the account-switch test must be able to fail — cost if wrong: none.
- Ruling P34, P36, P37, P39 (T12, T4): add `help` and `doc` icons per the board; web footer gets Terms and Privacy only (as the board), credits from core CREDITS; GeoNames line `City data © GeoNames (CC BY 4.0)`; Task 4 adds key_id to Download my data so the Privacy Policy is true — cost if wrong: none.
Task 1: dispatched (base 16e63b6, sonnet)
Task 1: implementer DONE b892e81 (pgTAP launch_hygiene 21, scripts 126, integration 86; node tests not RED-first)
Task 1: review (opus) spec ✅ quality Approved; 6 Minor (no mass-close guard; main() wiring untested; node tests not RED-first; last_seen_release not documented as internal; null args accepted; trigger fires on every update)
- Ruling R1: Task 1 minors 1, 2, 4, 5, 6 go in one minor-only fix round (resume implementer), controller-verified via RED/GREEN evidence (Phase 7 R1 precedent); minor 3 noted here — mass-close guard protects production from a taxonomy change in Overture — cost if wrong: one flag to pass on a legitimately large refresh.
Task 1: minor fix round dispatched (resume implementer)
CI green at b892e81 (checks, backend)
Task 1: minor fix round DONE d215061 (launch_hygiene 31, scripts 130; RED shown) — controller-verified (R1): guard in SQL count_missing_places, >10% refuses, trigger on update of title, invalid_argument guards
Task 1: complete (commits 16e63b6..d215061, review clean)
Task 2: dispatched (base d215061, sonnet)
Task 2: implementer DONE 217bd12 (scripts 144, push_receipts 16, integration 86; RED shown)
Task 2: review (opus) → Needs fixes: I1 record_push_tickets FK error (outbox row deleted mid-dispatch) fails the whole batch → every accepted row re-sent after re-claim; I2 a 2xx with an unusable body is treated as transient → possible duplicates
- Ruling R2: a 2xx reply Expo accepted but we can't read is permanent (not retried) — "never duplicated" (Review Focus 2) beats a rare lost push — cost if wrong: a push lost when Expo returns a malformed 200.
- Ruling R3: retry backoff (Task 2 minor 4) goes to Task 3: a `retry` row waits 2^attempts minutes (2, 4) before it can be claimed again (`push_outbox.not_before`), so a short Expo outage doesn't burn all 3 attempts — cost if wrong: retries up to 6 minutes late.
Task 2: minor (deferred): forget_push_tokens can delete a token re-registered after the ticket (low probability) → known-gaps line in Task 13
Task 2: fix round 1 dispatched (resume implementer; folds minors 1, 2, 3, 6, 7)
Task 2: fix round 1 DONE 192d453 (scripts 148, push_receipts 18, integration 86; RED shown)
Task 2: fix round 1/5 (7 addressed, 0 open; new minors N1 doc "every"→"any", N2 test ticket ids not unique per message, N3 timeout comment; out of scope: ops :399 status line, :398 orphan skip, claim_push_receipts not best-effort) ; commits 217bd12..192d453
Task 2: complete (commits d215061..192d453, review clean)
- Ruling R4: Task 2's N1–N3 and the out-of-scope ops lines (:398, :399) and best-effort claim_push_receipts fold into Task 3 (same files) — cost if wrong: none.
Task 3: dispatched (base 192d453, sonnet)
CI green at 192d453 (checks, backend)
Task 3: implementer DONE 3f73ff7 (schedules 38, scripts 156, integration 86; no SQL RED run; manual check sent within 2 min)
Task 3: review (opus) → Needs fixes: I1 the documented production check (cron job_run_details "succeeded") can't detect a wrong URL/key, because net.http_post only queues — status must show net._http_response codes and the runbook must name the legacy service_role JWT
Task 3: minor (noted): no RED run for the pgTAP file (process)
Task 3: fix round 1 dispatched (resume implementer; folds minors 1–8, 10)
CI: 3f73ff7 green (checks, backend)
Task 3: fix round 1 done (536d01f); RED only for schedules.mjs tests (process note)
Task 3: re-review dispatched (sonnet, scoped) on 3f73ff7..536d01f
Task 3: re-review (sonnet) → all addressed; controller verified items 4 and 8 wording in docs/ops/supabase.md:104,402
Task 3: complete (commits 192d453..536d01f, review clean)
Task 4: dispatched builder (sonnet), BASE 536d01f
CI: 536d01f green (checks, backend)
Task 4: builder done (df5920f) DONE_WITH_CONCERNS: attest_limit not a FriendlyCode; Deno npm cache needs normal npm in CI/Mac; verifiers tested with self-made certs only; no SQL RED (process)
Task 4: controller verified Apple App Attest root = apple.com copy (sha256 1C:B9:82:3B…C9:32, exact match)
Task 4: review dispatched (opus) on 536d01f..df5920f
Task 4: review (opus) → Needs fixes: I1 app-attest.test.mjs:175 rule-4 case also breaks rule 8, so deleting the rule-4 check stays green (brief: each rule broken alone)
Task 4: minor (folded into fix 1): M1 Play Integrity 401/403/404 → throw (500) and clear cached token; M2 store canonical key_id (base64 of verified keyHash); M3 chain-attack regression tests (rogue-signed leaf, expired intermediate, P-384 chain); M5 pnpm ignoredBuiltDependencies cbor-extract; M6 document cloud Deno-cache workaround in ops doc
Task 4: minor (deferred): M7 no separate SQL RED (process)
Ruling: attest_limit stays a raw code, not a FriendlyCode — device checks are silent (no user-facing copy), Task 6 treats any challenge/attest error as "skip, retry next launch"; global-constraints' "already exists" refers to the SQL error code from Phase 7 — cost if wrong: one FriendlyCode line + copy later
Task 4: fix round 1 dispatched (resume implementer; I1 + M1, M2, M3, M5, M6)
CI: df5920f green (checks, backend)
Task 4: fix round 1 interrupted — builder hit the usage limit (resets 20:30 UTC); resume the same builder after the reset
Task 4: fix round 1 resumed after the limit reset (21:46 UTC)
Task 4: fix round 1 done (b271a11); M5 ineffective — pnpm 10.32.1 still prints "Ignored build scripts" with ignoredBuiltDependencies
Task 4: minor (deferred): remove the dead `ignoredBuiltDependencies` key if it doesn't silence the warning (final fix wave) — cbor-x falls back to pure JS, warning is noise only
Task 4: re-review dispatched (opus, scoped) on df5920f..b271a11
Task 4: re-review (opus) → I1, M1, M2, M3, M6 addressed; M5 open (Minor)
Ruling: M5 — remove the dead `ignoredBuiltDependencies` key in the final fix wave (already deferred above); the warning stays, cbor-x falls back to pure JS — cost if wrong: one noisy install line
Task 4: minor (deferred): play-integrity.test.mjs:320 assert.rejects with a string message accepts any rejection — use /answered 401/ matcher
Task 4: minor (deferred): add an Apple-faithful variant (P-384 intermediate signing a SHA-256 leaf) to app-attest.test.mjs (re-reviewer probed: passes)
Task 4: complete (commits 536d01f..b271a11, review clean; M5 ruled)
Task 5: dispatched builder (sonnet), BASE b271a11
Task 5: builder done (f5c78e9) DONE_WITH_CONCERNS: expo-location plugin wrote always-location strings → set to false; pending link waits through onboarding; .well-known is force-static so APPLE_TEAM_ID / ANDROID_SHA256_CERT_FINGERPRINTS are build-time (Task 16 must set them in the web build env); code.tsx/loading.tsx wiring not rendered in tests; device steps pending an idle Mac
Task 5: review dispatched (opus) on b271a11..f5c78e9
CI: b271a11 green (checks, backend)
Task 5: review (opus) → Needs fixes: I1 the code.tsx / loading.tsx / (app)/_layout wiring is untested though harnesses exist (code.test.tsx, loading.test.tsx, onboarding-sequence.test.tsx); I2 README device checklists still use Expo Go commands (exp:// URLs, host.exp.exponent) that fail on a dev build
Task 5: minor (deferred): M5 no RED for routeAfterSignIn / SignedOutRedirect (process)
Ruling: preview/production builds require an https Supabase URL (on top of the private-host list) and an unknown APP_VARIANT throws — a hosted Supabase project is always https; the local stack is always http — cost if wrong: a self-hosted http backend would need the rule relaxed
Task 5: fix round 1 dispatched (resume implementer; I1, I2 + M1, M2, M3, M4, M6, M7)
CI: f5c78e9 green (prebuild, checks, backend)
Task 5: fix round 1 done (7ab7dc0)
Task 5: re-review dispatched (sonnet, scoped) on f5c78e9..7ab7dc0
Task 5: re-review (sonnet) → all addressed, no new breakage
Task 5: minor (deferred): README Pixel step 1 still says `pnpm --filter @finalmeal/mobile android` (expo start --android) — needs the dev build installed first (expo run:android); confirm wording on the Mac
Task 5: complete (commits b271a11..7ab7dc0, review clean)
Task 6: dispatched builder (sonnet), BASE 7ab7dc0
Task 6: builder done (ccc5567) DONE; ruling: attest call throws → token null still sent (brief step 3)
Task 6: review dispatched (opus) on 7ab7dc0..ccc5567
CI: 7ab7dc0 prebuild + checks green; backend cancelled by the newer push (ccc5567 covers it)
CI: ccc5567 prebuild + checks green
Task 6: review (opus) → Needs fixes: I1 attestation.test.ts:85-91 no longer guards the per-launch `attested` Set (sequential runs are skipped by SecureStore 'passed' anyway)
Ruling: preview and production builds set the iOS entitlement `com.apple.developer.devicecheck.appattest-environment = production` (via buildConfig by APP_VARIANT); development builds leave it unset — Apple defaults non-TestFlight/App Store builds to the development environment, and a production stack must reject `appattestdevelop` (Review Focus 1), so ad hoc testers would always fail — cost if wrong: one config line, confirmed on the Mac in Part B
Task 6: minor (deferred): lockfile re-resolved eslint-plugin-import peer specifiers (harmless churn)
Task 6: fix round 1 dispatched (resume implementer; I1 + M1, M2, M3, M4, M5 per ruling, M6, M7)
CI: ccc5567 backend green (all three jobs)
Task 6: fix round 1 done (130572d)
Task 6: re-review dispatched (sonnet, scoped) on ccc5567..130572d
Task 6: re-review (sonnet) → all addressed; builder's RED claim for I1 was mixed up — controller re-ran it: removing the `attested.has` guard fails exactly the 3 new once-per-launch tests (18 pass); file restored
Task 6: complete (commits 7ab7dc0..130572d, review clean)
Task 7: dispatched builder (sonnet), BASE 130572d
CI: 130572d green (prebuild, checks, backend)
Task 7: builder done (1cff1b6) DONE_WITH_CONCERNS: device checks pending an idle Mac; no RED for fit.ts / style-cache.ts; selected pin not raised + no Marker cap (known-gaps); bridge.ts trimmed to types, bridge.test.ts deleted; screen tests changed 5 lines beyond imports; mobile suite 1449 → 1393 (WebView protocol cases dropped per P24)
Task 7: review dispatched (opus) on 130572d..1cff1b6
CI: 1cff1b6 green (prebuild, checks, backend)
Task 7: review (opus) → Needs fixes: I1 style-cache.ts has no timeout (RN Android OkHttp timeouts are 0) — a hung style request leaves every map on the placeholder for the run, no Try again; sync-throwing fetcher leaves a rejected `pending`. I2 attribution button uses the platform default tint (iOS system blue), not a brand token
Task 7: minor (deferred): M10 no RED for fit.ts / style-cache.ts (process); M11 test-only exports primeMapStyle / resetMapStyleCache in style-cache.ts
Task 7: fix round 1 dispatched (resume implementer; I1, I2 + M1–M9)
Task 7: fix round 1 done (1c4edfc)
Task 7: re-review dispatched (opus, scoped) on 1cff1b6..1c4edfc
CI: 1c4edfc backend FAILED on infra (registry 'Rate exceeded', then db port 54322 already in use) — no test ran; re-run once the run finishes
Task 7: re-review (opus) → all addressed, no new Critical/Important
Task 7: minor (deferred): README iPhone step 1 should also check the attribution tint ("tinted, not blue") — only the Pixel step has it
Task 7: minor (deferred): NativePicksMap.tsx:740 effect reads getCachedMapStyleJson() instead of the resolved value (test-only coupling)
Task 7: minor (deferred): fix commit reformatted whole files; some screen-test lines exceed 100 cols (prettier not enforced)
Task 7: minor (deferred): spec §7 two back-to-back parentheticals
Task 7: complete (commits 130572d..1c4edfc, review clean; CI backend re-run pending after an infra failure)
Task 8: dispatched builder (sonnet), BASE 1c4edfc
CI: 1c4edfc green after re-running the infra-failed backend job (prebuild, checks, backend)
Task 8: builder done (436d04f) DONE_WITH_CONCERNS: rulings — Google `skip_nonce_check = true` in config.toml (native Google SDK gives no nonce control; Apple keeps the nonce), any non-network/timeout/rate-limit failure → sign_in_failed copy; real sign-ins pending an idle Mac / Part B (Google client IDs + iOS URL scheme from Josie)
Task 8: review dispatched (opus) on 1c4edfc..436d04f
Controller: 95b2ef8 needs list gains 9d Google sign-in IDs, 9e Play Integrity project number (pushed; its CI run covers 436d04f code)
Task 8: review (opus) → Needs fixes: I1 Google SDK session never signed out (google-signin 17 legacy client remembers the account) — on a shared Android phone the next person can be signed straight into the previous person's account
Ruling: after a provider sign-up, Back on the Name step signs out and returns to /welcome (not the Email step) — the person never used email — cost if wrong: one route change
Ruling: keep `usesAppleSignIn: true` on every iPhone build (plan-mandated; global constraints gate Apple on the entitlement) — before Part B, tapping Apple shows the error copy; report to Josie — cost if wrong: gate on an env var later
Task 8: fix round 1 dispatched (resume implementer; I1 + M1, M2, M3, M4, M5 per ruling, M6, M8)
Task 8: fix round 1 done (ca8f01f)
Task 8: re-review dispatched (opus, scoped) on 95b2ef8..ca8f01f
CI: pushed ca8f01f (cancels 95b2ef8's backend run; ca8f01f's run covers both)
Task 8: re-review (opus) → I1, M1–M6, M8 addressed; NEW N1 (Important): the kept Apple result in WelcomeScreen isn't tied to the session — after a sign-out a different person's retry reuses the previous person's names and skips the provider sheet
Ruling: the Name-step Back check (M5) reads `app_metadata.providers` (array) for apple/google, so an email account later linked through a provider still returns to Welcome; the Settings row keeps `app_metadata.provider` as the brief says, and its first-provider limit goes to known-gaps — cost if wrong: a row label
Task 8: fix round 2 dispatched (resume implementer; N1 + N2, N3, providers ruling)
Task 8: fix round 2 done (2a5a722)
Task 8: re-review round 2 dispatched (opus, scoped) on ca8f01f..2a5a722
CI: pushed 2a5a722 (cancels ca8f01f's backend run; 2a5a722's run covers it)
Task 8: re-review round 2 (opus) → all addressed, no new breakage
Task 8: minor (deferred): WelcomeScreen.tsx:113 — if getSession() throws after a successful run(), the kept result isn't set and Apple's one-time name is lost (privacy-safe, unlikely)
Task 8: minor (deferred): known-gaps Phase 8 line style (no **Phase 8:** prefix)
Task 8: complete (commits 1c4edfc..2a5a722 plus controller 95b2ef8, review clean, 2 fix rounds)
Task 9: dispatched builder (sonnet), BASE 2a5a722
CI: 2a5a722 green (prebuild, checks, backend) — covers Task 8 and the needs-list commit
Task 9: builder interrupted by the usage limit; resumed 06:50 UTC (work in the tree, uncommitted)
Task 9: builder done (b75220f) DONE_WITH_CONCERNS: no RED for oauth.spec.ts (unit RED kept); Part B — hosted redirect allow-list needs https://finalmeal.app/auth/callback; rulings — provider back-out (access_denied) returns quietly, failed sign-in reopens the sheet as `join` (no `do` on failure URL), providers on via a 3rd dev server (port 3002)
Task 9: review dispatched (opus) on 2a5a722..b75220f
CI: b75220f backend FAILED on infra again (registry 'Rate exceeded' → db port 54322 already in use) — second time (also 1c4edfc); re-run after the run finishes
Controller: deferred to Task 13 / final wave — make CI's backend start robust: on a failed `supabase start`, run `supabase stop --no-backup` before retrying (and/or pre-pull images with retries), so a registry rate limit doesn't leave a half-started stack holding port 54322
Task 9: review (opus) → Needs fixes: I1 packages/api/src/auth.ts — asSignInFailure duplicates signInWithIdToken's error mapping verbatim
Task 9: minor (deferred): M8 no RED for oauth.spec.ts (process)
Task 9: fix round 1 dispatched (resume implementer; I1 + M1–M7, M9)
CI: b75220f green after re-running the infra-failed backend job (prebuild, checks, backend)
Task 9: fix round 1 done (ff69977)
Task 9: re-review dispatched (opus, scoped) on b75220f..ff69977
Task 9: re-review (opus) → all addressed, no new Critical/Important
Task 9: minor (deferred): oauth.spec.ts:156 follow e2e regex accepts a URL without joined=followed — assert the "You’re following" notice and the follow status
Task 9: minor (deferred): preview/route.tsx Prettier-only reformat slipped into ff69977 (no behaviour change)
Task 9: minor (deferred): spec §5.3 + CallbackFlow.tsx:16 say the code "never reaches the server" — it reaches the server/CDN in the GET; the server never reads or renders it
Task 9: complete (commits 2a5a722..ff69977, review clean)
Task 10: dispatched builder (sonnet), BASE ff69977
CI: ff69977 green (prebuild, checks, backend)
Task 10: builder done (6f62762) DONE_WITH_CONCERNS: web uses `dataCollection` (all off) — installed @sentry/nextjs 11.24 has no sendDefaultPii; app uses sendDefaultPii: false; withSentryConfig from @sentry/nextjs/config; profile ID set in SessionProvider userId effect; scrubber drops the whole URL query; real crash + source maps pending Part B / idle Mac
Task 10: review dispatched (opus) on ff69977..6f62762
Task 10: review — Needs fixes. Important: (1) Sentry RN plugin auto-uploads without token → release build fails; (2) web user context never set. Minors folded into fix round 1: dataCollection explicit false; native-crash scrub gap note + Sentry server-side scrubbing for Part B; recursive breadcrumb scrub + data.url query strip; guarded init; SessionProvider crash-user test; CI prebuild with Sentry vars; getSentryExpoConfig. Fix base 6f62762; dispatched to builder ae7f9a9a34dc64118.
CI 6f62762: prebuild, checks, backend all green.
Task 10: fix round 1 committed 99b9ea1 (builder: all 9 fixed; metro now getSentryExpoConfig, bundle check pending Mac; added docs/ops/sentry.md). Re-review dispatched (sonnet).
Task 10: fix round 1/5 (9 addressed, 0 open — upload guard, web user, dataCollection, native gap note, deep scrub, guarded init, SessionProvider test, CI prebuild w/ Sentry vars, getSentryExpoConfig; commits 6f62762..99b9ea1). Controller verified @sentry/react-native/metro getSentryExpoConfig resolves (function).
Task 10: complete (commits ff69977..99b9ea1, review clean)
Task 11: started, BASE 99b9ea1, builder af20f6bbc13d53b74 (sonnet). Rulings in dispatch: profile cache owned by SessionProvider (P33); clear only on id→id or id→null; useCachedLoad hook (P35b).
Task 11: builder DONE_WITH_CONCERNS e568123 (refreshProfile falls back too; shared list no pull-to-refresh, refocus retry; offline-cache↔SessionProvider circular import; device check pending Mac). Review dispatched.
CI 99b9ea1: all green.
Task 11: review — Needs fixes. Important: useCachedLoad stale-run/post-signout races; off/blocked list served from cache; delete leave() clears only on signOut success; shared list no retry with cache. 5 minors folded (prettier, test split, attestation skips fromCache, clear on undefined→null, break circular import). Fix round 1 → builder af20f6bbc13d53b74.
Task 11: fix round 1 committed 33459c2 (offline-store.ts split, removeCached, seq guard, RefreshControl, attestation skips cache, clear on undefined→null). Re-review dispatched (sonnet). Push held until e568123 backend CI finishes.
CI e568123: all green.
Task 11: fix round 1/5 (9 addressed, 0 open — seq/user guard, removeCached for null lists, delete clears before signOut, shared-list RefreshControl, prettier, test split, attestation skips cache, clear on undefined→null, offline-store split; commits e568123..33459c2)
Task 11: minor (deferred): fire-and-forget saveCached could land just after a concurrent clear (ms window); delete leave() clears before signOut so a screen could re-save in the gap (negligible).
Task 11: complete (commits 99b9ea1..33459c2, review clean)
Task 12: started, BASE 33459c2, builder a6ee428d9c0ccdd73 (sonnet). P34/P36/P37 applied; P39 already done in Task 4 (export includes key_id). Ruling: Privacy Policy may mention the on-phone offline copy cleared at sign-out — Task 11 added local storage of viewed data — costs one sentence if Josie prefers not.
CI 33459c2: all green.
Task 12: builder DONE_WITH_CONCERNS 761daf6 (draft legal text; device checks pending Mac; 2 assertions updated for new state; Overture credit + licence sentence). Pushed; review dispatched.
Task 12: review — Needs fixes. Important: privacy "never collect location" false (CityPicker current-location); Private overstated; expo-web-browser ~58.1.0 outside SDK range; 30-day email deletion has no operator path (docs/known-gaps only). 11 minors folded.
Ruling: Privacy §4 reworded from the plan's "never collect your current location" to the one-time home-city lookup wording — the plan outline was false against spec line 140 / CityPicker — cost if wrong: one sentence; Josie approves the draft anyway.
Ruling: email-deletion operator command deferred to Part B (known-gaps + runbook), not built now — Part A has no prod; the promise only goes live with the site — cost: a Part B task.
Task 12: fix round 1 dispatched to builder a6ee428d9c0ccdd73.
CI 761daf6: all green.
Task 12: fix round 1 committed 4768893; pushed; re-review dispatched. Builder note: plain pnpm install would re-add eslint-config-next peer churn (frozen passes).
Canvas pre-check (Task 13): live version 1796683575-8f6e = Phase 7 publish; no newer hand edits. Ruling: Task 13 builder edits gen.py in scratch, generates, refreshes snapshot; controller publishes (artifact tools are controller-side) — cost: none. Ruling: docs/build-log/phase-8a.md written by controller after the final review (ledger is controller's) — cost: none.
Task 12: fix round 1/5 (15 addressed, 0 open — location wording, Private wording, expo-web-browser ~58.0.6, deletion runbook, networkidle, footer CSS, AD_ID blocked, reports-kept sentence, needs row 85, lockfile churn reverted; commits 761daf6..4768893)
Task 12: minor (deferred): reports-kept sentence says "who it was about" vs ops doc "ids and reasons" — slightly loose.
Task 12: complete (commits 33459c2..4768893, review clean)
Task 13: started, BASE 4768893, builder a103057e59605c12b (sonnet). Carried: CI db-start retry, known-gaps lines for deferred T2/T8/T11 items, README checklist wording (T5/T7 deferred).
CI 4768893: all green.
Task 13: builder DONE_WITH_CONCERNS ca99a88 (Maestro untested, Mac only; maestro JS subflow duplicates node helper query; CI retry syntax-checked only; decisions as P8-1..16). Pushed; review dispatched.
CI ca99a88: all green (new db-start retry step ran).
Task 13: review — Needs fixes. Important: add-dish-swap taps 'Add to Final Meal' (real CTA 'Choose one to replace'); README step 3 wrong on iPhone (Apple button shows). 11 minors folded. Fix round 1 → builder a103057e59605c12b.
Task 13: fix round 1 committed 602cdac; pushed; re-review dispatched.
Task 13: fix round 1/5 (13 addressed, 0 open — swap CTA, README step 3 per device, mailpit wait, selectors, share env origin + link assert, feed-only assert, Pixel step, CI sleep, WebLegal full credit, CLAUDE.md dev builds, P8-N note, known-gaps Closed lines; commits ca99a88..602cdac)
Task 13: minor (deferred → final wave): add-dish-swap.yaml:28/44/48/49 bare `Ramen Special`/`Chashu Bowl` may not match SlotRow's merged accessibilityLabel "<n>. <dish>, <place> · <city>" — use '.*Ramen Special, .*'.
Task 13: complete (commits 4768893..602cdac, review clean)
Ruling: publish the canvas after the final fix wave, not now — the final review may touch boards; one publish instead of two — cost: none.
Final whole-branch review dispatched (opus): range 5a3e44c..602cdac, package review-5a3e44c..602cdac.diff.
CI 602cdac: all green. Final review agent hit the usage limit (resets 11:50 UTC); resume same agent.
Final review (opus): With fixes. 0 Critical; Important: (1) crafted /join link forces save/follow for signed-in web visitors; (2) Apple hidden-email deletion + token revocation gap (docs, Part B). 6 minors; deferred triage: fix-before-merge D1–D5 + oauth regex + "never reaches server".
Ruling: /join resume runs at once only with a same-tab sessionStorage marker set by the list buttons or the OAuth callback; otherwise a one-tap confirm card (draft copy "Finish following?"/"Finish saving this dish?") — closes the forced-action link while keeping one-tap flows — cost if wrong: copy tweak or one extra tap.
Ruling (overturns Task 8 ruling): Apple button shown only when APPLE_SIGN_IN=on (extra.appleSignIn), set in Part B — device checks before Part B no longer show an always-failing button — cost if wrong: one env value to set in Part B.
Ruling: Apple private-relay sender registration and Apple token revocation on deletion recorded as Part B, blocking App Store submission (needs, runbook, known-gaps) — no Apple account yet — cost: a Part B task.
Final fix wave dispatched (one fresh sonnet builder) with final-fix-wave.md.
Final fix wave: 11 commits 602cdac..c099799 (builder DONE_WITH_CONCERNS: usesAppleSignIn entitlement can't be gated — prebuild-config adds it; button gated only). Pushed; scoped re-review dispatched.
Canvas published: version 1796831074-7dc5 over 1796683575-8f6e (About, WebLegal drafts; Settings version link; canvas.json). Live Settings/canvas.json matched git base before publish. Snapshot in design/canvas/project matches.
CI c099799: all green.
Final fix-wave re-review (opus): all addressed except D4 (Minor) and new Minor: spec §5.1 said the Apple entitlement is gated. No Critical/Important. Out-of-scope: App ID capability not in needs; push fallback runs for 401/403; signed-out crafted email sign-in still auto-follows; stale attest mark on forced sign-out; e2e gaps (save confirm card, marker-spent assert).
Ruling: no second fix wave (one wave per process). Spec §5.1 entitlement sentence corrected by the controller in the build-log docs commit (docs-only, one sentence) — cost if wrong: none.
Task final: parked — D4 Maestro swap flow checks Feed not You — Ruling: real, device-only, Maestro flows already expect first-run tweaks on the Mac; known-gaps line added — cost: a few YAML lines on the first Mac run.
Task final: parked — push fallback for 401/403 — Ruling: real, only bites with a wrong EXPO_ACCESS_TOKEN (Part B); known-gaps line — cost: slow failing sends until fixed.
Task final: parked — signed-out visitor on a crafted /join link who signs in by email auto-finishes the follow — Ruling: accepted for testers (the visitor did sign in on that page); known-gaps line, raise with Josie — cost: a possible unwanted follow, undoable.
Task final: parked — stale attest.passed mark after forced sign-out; e2e lacks save-card and marker-spent asserts — Ruling: harmless / coverage nice-to-have; known-gaps line for the first — cost: none.
Controller docs: needs row 3 now says the App ID needs the Sign in with Apple capability before the first iPhone cloud build.
