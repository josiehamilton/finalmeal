# Phase 7 build log

Copied from the gitignored ledger (`.superpowers/sdd/2026-12-07-phase-7-trust-safety/progress.md`) so a fresh session anywhere can see what was built and decided. Review packages, pre-flight tables and reports stay local and are not needed to continue.


Spec: docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md. Branch phase-7-trust-safety from main 0c39fea + plan commit cbac07a. Cloud session.

## Rulings
- Ruling: Josie's "Approved let's role with it for now" (2026-12-07) = approval of the Phase 7 plan with all 17 Decisions at their defaults — cost if wrong: rework on any decision she later changes.
- Ruling: Task 12's device steps are pending an idle Mac (cloud session) — cost if wrong: none.
- Ruling: tasks run sequentially (shared local DB) — cost if wrong: slower wall-clock.

## Progress
Setup: install, db:start, env:local; Playwright browser shim in the session scratchpad. Edge runtime is not started by db:start; tasks with Edge Functions run `pnpm exec supabase functions serve </dev/null`.
Pre-flight: dispatched (opus) → preflight.md
Pre-flight (opus): 57 rows, 24 problems (2 advisory); table + rulings in preflight.md. Every task dispatch points at its preflight rows.
- Ruling P1–P3 (T1): add picks/feed/tags pgTAP files the revokes break to Modify; Priya pick_tags test tags Priya's pick as superuser first (anon 0, Priya 1); create profile.test.ts — plan tests could not run/fail as written — cost if wrong: none.
- Ruling P4–P6 (T2): accepting a request across a block expects `profile_unavailable` (decline → `request_not_found`); web e2e block() helper uses blockUser; spec §4 follows row names block_user — matches existing function behaviour — cost if wrong: one test expectation.
- Ruling P7–P9 (T3): drop "and so does Sam himself" (search_people never returns the caller); drop the root .env.example item (none exists); attestation limit counts rows (10 failed calls) — cost if wrong: none.
- Ruling P10–P11 (T4): expect `Omakase · Sushi Dai` per the seed; dismissal case uses Mike and Ari, dismiss one, then Dev (the plan's case asserted nothing) — cost if wrong: none.
- Ruling P12, P24 (T5): follow-request throttle test mirrors notifications.test.sql 207–225 and expects 0 pushes; add database.types.ts to Files — cost if wrong: none.
- Ruling P13, P16 (T5→T6): list_save_push_log.actor_id references profiles on delete cascade; storage insert policies require the caller's profile and T6 asserts a deleted account's token can't upload — a still-valid JWT after deletion must not write — cost if wrong: one policy.
- Ruling P14, P21 (spec sync): T5 adds dishes.created_by and list_save_push_log to spec §4; T7 adds data_exports; T11 adds the report action to spec §5.3 — spec changes in the same change (CLAUDE.md) — cost if wrong: none.
- Ruling P15, P17 (T6/T7): T7 adds the data-export log line to the ops "Account deletion" section; export tags assert {kind:'personal', name:'Late night'} (no slug) — cost if wrong: none.
- Ruling P18–P20 (T8/T9): Produces line says useBlock().confirmUnblock; Blocked accounts uses the `users` icon, flag/block icons are new (no board, Decision 13); "DiscoverFilters sheet" = FiltersSheet.tsx — cost if wrong: icon swap.
- Ruling P22–P23 (advisory, adopted): core safety.ts exports REPORT_COPY for app and web; T9 puts Download my data in one hook used by both screens — avoids duplicated copy/logic — cost if wrong: none.
Task 1: dispatched (base cbac07a, sonnet)
Task 1: implementer DONE 8f82ab7 (db:test 1566, api 264, integration 75, e2e 42; raw-REST integration not RED-first)
Task 1: review dispatched (opus, cbac07a..8f82ab7)
Task 1: review (opus) spec ✅ quality Approved; 10 Minor (ops runbook stale x2; weak block/home_place/stats asserts; env parsing duplicated; raw-REST not RED-first; no get_profile_picks block case; get_my_profile city label; per-row can_see cost)
Task 1: complete (commits cbac07a..8f82ab7, review clean)
- Ruling R1: minors 1–6, 8, 9 go in one minor-only fix round (resume implementer), controller-verified via RED/GREEN evidence (Phase 6 R9 precedent); minor 10 → a Phase 8 known-gaps line; minor 7 noted here — cost if wrong: a missed minor regression caught by the final review.
Task 1: minor fix round dispatched
Task 1: minor fix round DONE 4a0e7cd (db:test pass, integration 75, api 264; RED shown for 4/5/8/9) — controller-verified (R1)
Task 2: dispatched (base 4a0e7cd, sonnet)
Task 2: implementer DONE 7099990 (blocks.test 34, api 270, integration 25, join e2e 16)
Task 2: review dispatched (opus, 4a0e7cd..7099990)
Task 2: review (opus) → Needs fixes: I1 block→unblock resurrects stale follow activities/notifications/queued pushes; 3 Minor
Task 2: fix round 1 dispatched (resume implementer; I1 + M1–M3)
Task 2: fix round 1 DONE 0878e66 (blocks.test 43; RED 34/35/39/40)
Task 2: fix round 1/5 (4 addressed, 0 open; commits 7099990..0878e66)
Task 2: complete (commits 4a0e7cd..0878e66, review clean)
Task 2: minor (deferred): blocks.test.sql:129 leftover no-op test_login('...0003') line
Task 3: dispatched (base 0878e66, sonnet)
Task 3: implementer DONE_WITH_CONCERNS f3a886a (pgTAP 26 suites, trust 54; scripts 90; api 275; edge/API tests not RED-first; pg_cron works locally)
Task 3: review dispatched (opus, 0878e66..f3a886a)
Task 3: review (opus) spec ✅ quality Approved; 9 Minor (record_attestation race; sweep/trigger lock every candidate; refresh >= 0 asserts nothing; integration hint/toThrow loose; stale ops rows; spec §4 bullet order; known-gaps lacks hosted attestation gap; not RED-first; nits)
Task 3: complete (commits 0878e66..f3a886a, review clean)
- Ruling R2: Task 3 minors 1–7 and 9 go in one minor-only fix round (resume implementer), controller-verified (R1 precedent); minor 8 noted here — cost if wrong: a missed minor regression caught by the final review.
Task 3: minor fix round dispatched
Task 3: minor fix round DONE 8a7869b (db:test pass, scripts 91, api 275, trust integration 2; RED for item 9) — controller-verified (R2)
Task 4: dispatched (base 8a7869b, sonnet)
Task 4: implementer DONE_WITH_CONCERNS 9fa9d25 (core 177, api 281, scripts 97, db:test 1715; core not RED-first; unflag→re-flag concern)
Task 4: review dispatched (opus, 8a7869b..9fa9d25)
Task 4: review (opus) → Needs fixes: I1 a moderator's unflag is undone by any single new report; I2 pnpm mod echoes a malformed DATABASE_URL (password) — reproduced; 7 Minor
- Ruling R3: after a moderator changes someone's level, the auto-flag counts only reports filed after that moderator event (count resets; report statuses untouched) — keeps Decision 3's promise that fresh accounts can't undo a moderator; option "dismiss open reports on unflag" rejected because it rewrites the queue — cost if wrong: reports from before an unflag need re-filing to count.
- Ruling R4: `pnpm mod` write commands need `--remote` for any non-local host — guards against a stray DATABASE_URL — cost if wrong: one extra flag in Phase 8.
- Ruling R5: reportTitle('profile') requires a username (no unpinned "Report this person" copy) — cost if wrong: none.
Task 4: minor (noted): core tests not RED-first; reporting a private profile is allowed (correct per brief)
Task 4: fix round 1 dispatched (resume implementer; I1 I2 M1–M5)
Task 4: fix round 1 DONE 1c49dcd (reports.test 50, scripts 102, core 177, api 281; RED shown) — builder hit a usage limit after committing; controller re-ran moderation.test.mjs (11 pass) and both malformed DATABASE_URL cases (no secret printed)
Task 4: fix round 1 re-review dispatched (opus, 9fa9d25..1c49dcd)
Task 4: fix round 1/5 (7 addressed, 0 open; commits 9fa9d25..1c49dcd)
Task 4: complete (commits 8a7869b..1c49dcd, review clean)
Task 4: minor (deferred): isLocalHost has no test for localhost.evil.com or [::1] (code handles both); reportTitle overloads mean UI callers must narrow 'profile' before calling
- Ruling R6: Task 5 also switches _set_trust/_evaluate_trust from `for update` to `for no key update` on the profile row (new migration) — avoids a rare deadlock when two people report each other at once (re-review out-of-scope note) — cost if wrong: none.
Task 5: dispatched (base 1c49dcd, sonnet)
Task 5: implementer DONE 0a61964 (db:test 1772, abuse_limits 48; api 287; RED shown)
Task 5: review dispatched (opus, 1c49dcd..0a61964)
- Task 5: review — Needs fixes (2 Important: _folder_object_count exposed over RPC for any uid; too_many_tags copy not pinned). Minors 1–3 folded into fix 1.
- Ruling R7: notifications.test.sql left unchanged in Task 5; throttle coverage lives in abuse_limits.test.sql — keeps one home per feature — cost if wrong: one extra test file later.
- Task 5: fix 1 dispatched (resume builder ad2679d18d1638b6e)
- Task 5: fix 1 committed 4f4701f (0a61964..4f4701f) — db 1780, api 287, typecheck/lint green. Minor 1 RED by construction only (run aborted earlier); Minor 2 passed first run (quiet rule already covered follow_requested).
- Task 5: re-review dispatched (opus, 0a61964..4f4701f)
- Task 5: re-review Approved (fix 0a61964..4f4701f). Deferred minors: abuse_limits.test.sql:275-277 name-pattern guard is weak (harmless); :277-281 quiet-request assertion could narrow to follow_requested and assert the activity row exists.
- Task 5: complete (1c49dcd..4f4701f)
- Task 6: dispatched (sonnet, base 4f4701f)
- CI green on 4f4701f (checks, backend)
- Task 6: built 054b623 (4f4701f..054b623) — db 29 files PASS, api 292, integration account 4, node 9. Builder rulings: P15/P13/P16 applied; existing FKs already set null; hard delete via should_soft_delete:false; only reauth_required mapped; no back-fill of earlier retired slugs (noted in ops doc).
- Task 6: review dispatched (opus, 4f4701f..054b623)
- Task 6: review — Needs fixes (Important: FK-loop test is a tautology; use a uuid-column scan). Minors 1–5, 7 folded into fix 1. Minor 6 (lost-response retry → treat as deleted when getUser says gone) handed to Task 9.
- Task 6: fix 1 dispatched (resume builder a495e18fb7ea3c6d5)
- CI green on 054b623 (checks, backend)
- Task 6: fix 1 committed d813c41 (054b623..d813c41) — db 1798, node 11, api 292, integration 4. Builder rulings: 401 parse failure returns existing `unauthorized` code; scan floor 50 of 55 uuid columns; removed count from DELETE response.
- Task 6: re-review dispatched (opus, 054b623..d813c41)
- Task 6: re-review Approved (054b623..d813c41). Deferred minors: (A) ops doc supabase.md:464 still says "loops over every foreign key" → folded into Task 7 (it edits that section, P15); (B) account-deletion.test.mjs:96/:135 hang instead of fail on regression (fake fetch should cap calls) → whole-branch review; (C) delete-account fetch to /auth/v1/user outside try (cosmetic); (D) scan skips jsonb/uuid[] (fine today).
- Task 6: complete (4f4701f..d813c41)
- Task 7: dispatched (sonnet, base d813c41)
- CI green on d813c41 (checks, backend)
- Task 7: built 07ec44c + f73c595 (format) (d813c41..f73c595) — db 1827, api 298, integration export 2. No integration RED (process note). Builder rulings: export_limit as domain message; profile_not_found before limit; home_city via city_label; tags ordered kind,name, no slug; picks ordered as get_profile_picks; no `id` key anywhere asserted; advisory lock for the limit. Prettier warning on docs/ops/supabase.md is pre-existing (d813c41 warns too); CI doesn't check docs formatting.
- Task 7: review dispatched (opus, d813c41..f73c595)
- Task 7: review — Needs fixes (Important: shared_lists.filter exports raw tag uuids; the `$.**.id` test only checks key names). Minors 1, 2, 4, 5 and 6 folded into fix 1; Minor 3 optional.
- Ruling R8: the export resolves shared-list filter tag ids to names (`food_types`, `dietary`, `personal_tags`); the other filter keys are unchanged — because the brief says no ids, and the download should be readable — cost if wrong: the export can't be re-imported to recreate a filter exactly (there is no import feature).
- Task 7: fix 1 dispatched (resume builder aaba39d1f250f448f)
- Task 7: fix 1 committed a06136b (f73c595..a06136b) — db 1833, api 298, integration 2. RED for Important 1 captured; Minor 1 RED via a temporary unfiltered function. New helper public._export_list_filter (no client execute).
- Task 7: re-review dispatched (opus, f73c595..a06136b)
- CI f73c595: checks green, backend cancelled (superseded by a06136b push; concurrency)
- Task 7: re-review Approved (f73c595..a06136b). Deferred minors → whole-branch: helper needn't be security definer + pgTAP privilege assert; pgTAP for dietary/personal_tags/unknown-id mapping; stale "Mike has made two" comment (data_export.test.sql:81); ops doc "no id anywhere" wording (storage paths hold own uid); optional flag "i" on uuid regex; ExportSharedList.filter.scope typing.
- Task 7: complete (d813c41..a06136b)
- Task 8: dispatched (sonnet, base a06136b)
- CI green on a06136b (checks, backend)
- Task 8: built 7789f60 (a06136b..7789f60) — mobile 1334 (107 suites), lint/typecheck green. Builder rulings: feed fallback router.replace('/(app)/feed'); block failure as Alert; details sliced + maxLength; Report this spot on source='custom'; menu closes before sheet opens; profile button plain 44px in ScreenHeader right slot; own-item absence tests in report-block.test.tsx; new MoreOptionsButton.tsx. Visual checks pending an idle Mac.
- Task 8: review dispatched (opus, a06136b..7789f60)
- Task 8: review — Needs fixes (Important: iOS menu→report presents a second Modal while the first dismisses, so Report likely never opens on iPhone; the title uses Newsreader 400, but 300 was pinned). Minors 1–8 folded into fix 1.
- Ruling R9: More options uses one Modal whose content switches from the options to the report form — iOS can't present a second Modal while the first is dismissing, and one sheet avoids timing hacks — cost if wrong: a small restructure of MoreOptionsButton.
- Device checklist add (Task 12): More options → Report this pick opens on iPhone 17; the details field stays above the keyboard on Pixel 10.
- Task 8: fix 1 dispatched (resume builder a3028779d28e93c47)
- CI green on 7789f60 (checks, backend)
- Task 8: fix 1 committed 8a7fff9 (7789f60..8a7fff9) — mobile 1340, lint/typecheck green. New SheetShell (one Modal), OptionsRows/ReportForm contents. Builder rulings: backdrop is a flex:1 pressable inside the avoider column; KeyboardAvoider wraps every SheetShell; Modal-count mock in the test.
- Task 8: re-review dispatched (opus, 7789f60..8a7fff9)
- Task 8: re-review Approved (7789f60..8a7fff9). Deferred minors: ReportSheet standalone has no caller/test (whole-branch); Android KeyboardAvoider inside a Modal unverified (device check).
- Device checklist adds (Task 12): after a block from the report done step, the sheet dismisses and the screen pops cleanly on iPhone 17 (no stuck overlay); report details field above keyboard inside the Modal on Pixel 10 (if not, give SheetShell a Modal-aware avoider mode).
- Task 8: complete (a06136b..8a7fff9)
- Task 9: dispatched (sonnet, base 8a7fff9)
- CI green on 8a7fff9 (checks, backend)
- Task 9: built 5292a08 (8a7fff9..5292a08) — mobile 1377 (110 suites), lint/typecheck green, frozen install clean. Builder rulings: lost-response via checkSession()==='gone'; PrimaryButton danger variant with night label (contrast); custom Blocked row (no Follow); verified code kept across Cancel; no expo-sharing config plugin (Phase 8); no email → unknown copy; CodeInput onComplete no-op; file.create overwrite; lockfile extra lines; a prettier slip was reverted.
- Task 9: review dispatched (opus, 8a7fff9..5292a08)
- CI green on 5292a08 (checks, backend) — frozen lockfile OK in CI
- Task 9: review Approved (8a7fff9..5292a08) with minors. Minors 1–6 sent as a controller-verified minors round (R1/R9 precedent). Minor 7 for Josie: filled danger button (#FF7A6B, night label) is a new visual element with no board.
- Task 9: minors round dispatched (resume builder a9e6b6bacf008c366)
- Task 9: minors round 9f73b74 + 2e5c2c4 (typecheck fix in a test). Controller-verified: GoTrue live check (deleted user's token → 403 error_code user_not_found); mobile 1383, api 309, typecheck+lint 10/10 green; delete-account diff read.
- Ruling R10: a session that's gone (revoked or expired) during the delete signs out quietly with no "deleted" claim — only a confirmed user_not_found/404 says "Your account is deleted." — cost if wrong: a rare silent jump to Welcome.
- Ruling R11: a 5xx or network error on the lost-response check keeps the person on the screen with the friendly error (no sign-out) — cost if wrong: one retry.
- Task 9: complete (8a7fff9..2e5c2c4)
- Task 10: dispatched (sonnet, base 2e5c2c4)
- Task 10: built b7c7743 (2e5c2c4..b7c7743) — mobile 1394 (111 suites), lint/typecheck green. No RED run for the attestation unit tests (process note). Builder rulings: merge notice wins over photo notice; Discover error mode only when profile null + error; the map mounts at world view in the error state; attest only onboarded profiles; mergeFailed true on every post-promote failure path.
- Task 10: review dispatched (opus, 2e5c2c4..b7c7743)
- CI 2e5c2c4: checks green, backend cancelled (superseded by b7c7743)
- CI green on b7c7743 (checks, backend)
- Task 10: Opus review interrupted by usage limit (resets 21:00 UTC); resume via SendMessage to a722fb7053a85ef8c after the reset.
- Task 10: review — Needs fixes (Important: new accounts not attested when onboarding finishes in this launch). Minors 1, 2, 4, 5 in fix 1; Minor 3 → known-gaps Phase 8 line; Minor 6 optional.
- Open decision for Josie (D-T10): when both the photo and the tags/note fail after "Make it a Final Meal instead", only the tags/note notice shows; a combined line ("Saved as a Final Meal, but your photo, tags and note didn’t save. Edit the pick to add them.") would be clearer. New copy, her call; current build: merge notice wins.
- Task 10: fix 1 dispatched (resume builder a48ff8cdf4b3aa190)
- Task 10: fix 1 committed b082aa1 (b7c7743..b082aa1) — mobile 1395, lint/typecheck green. RED for Important 1 and Minor 2 captured. Builder rulings: effect keyed on the onboarded user id, client from clientRef; Minor 6 skipped (not cheap).
- Task 10: re-review dispatched (opus, b7c7743..b082aa1)
- Task 10: re-review Approved (b7c7743..b082aa1). Deferred minor: SessionProvider.test.tsx:148-149 second-refresh assertion could await settle.
- Task 10: complete (2e5c2c4..b082aa1)
- Task 11: dispatched (sonnet, base b082aa1)
- CI green on b082aa1 (checks, backend)
- Task 11: built 316698d (b082aa1..316698d) — web unit 65, web e2e 45 (3 new), build/lint/typecheck green. Builder rulings: no ReportDialog component unit test (web vitest has no jsdom; logic in lib/report-list.ts, dialog covered by e2e); e2e has its own serviceRoleKey() reader (import.meta under CJS); useDialog extracted from SignupSheet; report=1 read server-side as reportOnArrival; footer button hidden while session loads (race); smoke colour vs board MUTED to check; dialog name follows heading; Phase 6 assertion in shared-list.spec.ts:33 flipped; bottom sheet under 640px, card above; e2e checks target_label contains the title. (The leftover next-server is Supabase Studio's container.)
- Task 11: review dispatched (opus, b082aa1..316698d)
- CI green on 316698d (checks, backend)
- Task 11: review — Needs fixes (Important: done state loses focus so Escape and screen-reader feedback break; owner e2e can pass without the owner check). Minors 1–6 in fix 1 (Minor 1 also fixes Phase 6 SignupSheet focus return under StrictMode).
- Ruling R12: the web ReportDialog is a bottom sheet at every width, matching SignupSheet — two dialogs on one page should look alike — cost if wrong: one CSS block to add back.
- Note for Josie: `Report this list` also shows in the phone-width web footer (only the WebDesktop board has it).
- Task 11: fix 1 dispatched (resume builder a59e2c2b1683ccfc9)
- Task 11: fix 1 committed f75b4cc (316698d..f75b4cc) — web unit 65, e2e 47, build/lint/typecheck green. RED captured for Important 1, Important 2 and Minor 1. Builder rulings: Send uses aria-disabled + ref guard; Escape on document for both dialogs.
- Task 11: re-review dispatched (opus, 316698d..f75b4cc)
- Task 11: re-review Approved (316698d..f75b4cc). Deferred → whole-branch: (A) owner e2e should assert footer text count 0 (covers the placeholder); (B) add reason:'spam' to the stored-report match; (C, optional) aria-busy on Send, aria-describedby on Done; (D, optional) e2e that an aria-disabled Send does nothing.
- Task 11: complete (b082aa1..f75b4cc)
- Canvas pre-check: live version 1796523511-0158; gen.py reproduces every live board except Privacy (a hand edit with the newer visibility copy matching the app) — merge into gen.py in Task 12 (closes needs row 11).
- Task 12: dispatched (sonnet, base f75b4cc)
- CI green on f75b4cc (checks, backend)
- Task 12: built 65346d3 (f75b4cc..65346d3) — all local checks green (db 1833; unit: api 309, core 177, web 65, mobile 1395, scripts 113+1 skip, tokens 14; integration 86; e2e 47; lint/typecheck/web build). Live Privacy edit merged into gen.py (cmp identical) → needs row 11 Done. Builder rulings: Privacy board section gap 16 (as built); "(draft)" in new board titles; notifications-cursor gap retagged Later; photo zip added to Later.
- Canvas published: version 1796683575-8f6e over 1796523511-0158 (Privacy updated; MoreOptions, Report, Blocked, DeleteAccount, WebReport drafts; canvas.json). Snapshot in design/canvas/project matches.
- Device steps 1–2: pending an idle Mac.
- Task 12: complete (f75b4cc..65346d3)
- Final whole-branch review: dispatched (opus, main..65346d3)
- Final review: Ready to merge after fixes (no Critical). Important: docs/build-log/phase-7.md missing (controller writes it). Minor wave A–D (docs; unflag demotes trusted accounts; tests; small code). For Josie: production trust needs real attestation (Phase 8 launch blocker); Decision 9 FYI on retired slugs and reports-about kept.
- Ruling R13: unflag only acts on a flagged account (`mod_unflag` in SQL raises not_flagged otherwise) — trust stays sticky and a slip can't reset the report window — cost if wrong: a moderator must use a different command to demote, which nothing needs.
- Ruling R14: keep the OptionsSheet/ReportSheet wrappers (named in the brief as public components) and give ReportSheet its own render test — cost if wrong: two small unused components.
- Final fix wave: dispatched (sonnet, base 65346d3)
Final fix wave DONE 91a4b30 (db:test 1847, api 313, web 65, mobile 1396, scripts 115+1 skip, integration 86, e2e 47; RED shown for B1 and D1); pushed
- Builder ruling: delete-account handler moved to _shared as handleDeleteAccount(request, deps) so Node can test it; a network failure on the identity lookup answers 500 delete_failed (retryable, not an auth failure) — cost if wrong: a bigger diff.
- Builder ruling: mod_unflag locks the profile row (for no key update) like _set_trust; not_flagged isn't exposed to the app, so not in errors.ts — cost if wrong: none.
Final fix wave re-review (opus): all items addressed except B1 script test (Important: moderation.test.mjs doesn't exercise the unflag call/not_flagged message); 6 Minor (README serve note placement; plan header stale "move it" clause; delete-account 405 duplicated in index.ts; handler tests miss 405/missing-Bearer; export.ts repeats ListScope; data_export owner-filter test could pass vacuously)
- Ruling R15: one small fix round on the fix wave (Important + all 6 Minors, same builder), controller-verified by evidence — the Important is a requested test that's missing — cost if wrong: none.
Final fix wave round 2: dispatched (resume builder)
Final fix wave round 2 DONE dbf0299 (scripts 119+1 skip, db:test 1848, api 313, integration 86; RED shown: run not exported; mutation checks on the catch and the function name) — controller-verified (R15): delete-account index.ts is wiring only, handler checks 405 → not_configured → 401 → …; scripts re-run 119 pass
Phase 7 finished 2026-12-07: whole-branch review and its fix wave done, branch pushed. Waiting on Josie's OK to merge into main. Device checks pending an idle Mac.

Merged into `main` 2026-12-08 (fast-forward 0c39fea..phase-7-trust-safety) on Josie's OK; all local checks and CI green.
