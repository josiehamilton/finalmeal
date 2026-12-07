# Phase 6 build log

Copied from the gitignored ledger (`.superpowers/sdd/2026-11-26-phase-6-sharing/progress.md`) so a fresh session anywhere can see what was built and decided. Review packages and reports stay local and are not needed to continue.


Spec: docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md. Branch phase-6-sharing from phase-5-discover (cd5864b) + plan commit 58b1a8d. Cloud session.

## Rulings
- Ruling: Josie's "keepy building" (2026-12-02) = approval of the Phase 6 plan with all 18 Decisions at their defaults — it answered "Reply approved … and I'll start building" — cost if wrong: rework on any decision she later changes.
- Ruling: device steps of Task 9 are pending an idle Mac (cloud session) — cost if wrong: none.
- Ruling: tasks run sequentially (shared local DB; db:reset by one agent breaks another) — cost if wrong: slower wall-clock.

## Progress
Pre-flight: T1→T2 (core normal form/slug rules mirrored in SQL via shared case table — consistent); T2→T3 (_list_pick_ids/_list_counts consumed — consistent); T3→T4–6 (getSharedList/searchSharedLists/saveList/listSlug — consistent by interface); T6↔T7 (both render /l/[slug], app vs web — separate files); every task's own tests match its files. No conflicts found.
Task 1: dispatched (base 58b1a8d, sonnet)
Task 1: implementer DONE 3f5c3d6 (core 134; RED by removal, not a prior run)
Task 1: review (opus) → Needs fixes: I1 shared case table misses SQL-divergence rows (slug cut boundaries, non-decomposing letters, NFKD compat forms, code-point sort, dup counting, uuid forms, cityKey bounds); I2 isCityKey counts UTF-16 units and accepts control chars/NUL; I3 filterForChip widens to everything when a tag is missing
- Ruling R1: slugs fold ø→o, ß→ss, æ→ae, œ→oe, ł→l, đ→d, ð→d, þ→th, ı→i (both cases) before NFKD, in core and in Task 2's SQL (via translate/replace, not unaccent), so Smørrebrød → smorrebrod and Straße → strasse, and the two sides match exactly — plan said NFKD only, which gave sm-rrebr-d — cost if wrong: one small map on each side.
- Ruling R2: ‘ (U+2018) and ʼ (U+02BC) are dropped like ' and ’ (Josie‘s → josies) — same intent as the plan's apostrophe rule — cost if wrong: none.
- Ruling R3: filterForChip returns null when the tag isn't in the picks; callers hide Share — never widen a share silently — cost if wrong: none.
- Ruling R4: defaultListTitle clamps to 80 characters (whole code points) so a default title is always valid — cost if wrong: none.
Task 1: fix round 1 dispatched (resume implementer)
Task 1: fix round 1 DONE 790448b (core 166; RED 13 failed shown)
Task 1: fix round 1/5 (4 addressed, 1 new Important: lower-casing moved before NFKD drops NFKD-produced capitals e.g. Pizza™ → pizza; + NUL row not reproducible in SQL; trim/C1 parity) ; commits 3f5c3d6..790448b
- Ruling R5: slug pipeline = fold (both cases in the map) → NFKD → strip U+0300–U+036F → ASCII lower-case → drop apostrophes → replace → trim/cut; only the U+0300–U+036F mark range is stripped (SQL can mirror a fixed range; \p{M} it can't) — cost if wrong: rare marks outside that range become '-'.
- Ruling R6: cityKey checks use ASCII whitespace only for the blank-name test and refuse C0, DEL and C1 (U+0080–U+009F) controls; the NUL row becomes \u0001 — so SQL can mirror them exactly — cost if wrong: none.
Task 1: fix round 2 dispatched (resume implementer)
Task 1: fix round 2 DONE 4efbb55 (core 172; RED 4 failed shown)
Task 1: fix round 2/5 (4 addressed, 0 open; reviewer reproduced the whole case table in SQL); commits 790448b..4efbb55
Task 1: complete (commits 58b1a8d..4efbb55, review clean)
Task 1: minor (deferred): core NFKD (ICU) vs Postgres normalize() could differ on newer Unicode characters
- Ruling R7: Task 2's `_list_slug_base` uses the R5 pipeline in SQL (translate/replace fold, normalize NFKD, strip U+0300–U+036F, ASCII lower, drop ' ‘ ’ ʼ, runs → '-', btrim, 50/51 cut, <3 → list), NOT extensions.unaccent as the plan's Task 2 text says — unaccent diverges from core — cost if wrong: none.
Task 2: dispatched (base 4efbb55, sonnet)
Task 2: implementer DONE 3232193 (pgTAP 22 files, shared_lists 140; api unit 257; integration all)
Task 2: review (opus) spec ✅ quality Approved; 8 Minor (helper privilege pins; constraint name in test; no-op writes bump updated_at; note trim ASCII-only; unreachable fallback error/comment; private slug 16-bit guessable; spec §5.3 wording incomplete; unit tests not RED-first)
- Ruling R8: private owners' slug endings become 8 hex from extensions.gen_random_bytes (32 bits), not 4 from random() — Decision 1 promises "can't be guessed" and 16 bits is enumerable — cost if wrong: longer private links (e.g. priyas-vancouver-3f9a1c2e).
- Ruling R9: minors 1–5 and 7 plus R8 go in one minor-only fix round as a NEW migration (Task 2's is pushed); controller verifies via the RED/GREEN evidence (Phase 4 precedent) — cost if wrong: a missed minor regression caught by the final review.
- Ruling R10: account deletion frees slugs (owner_id on delete cascade) → known-gaps under Phase 7 — cost if wrong: none now.
Task 2: complete (commits 4efbb55..3232193, review clean); minor fix round dispatched (resume implementer)
Task 2: minor fix round DONE 4a32eae (pgTAP 1406 / shared_lists 149; RED 5/149 shown) — controller-verified via evidence (R9); pushed
Task 3: dispatched (base 4a32eae, sonnet)
Task 3: implementer DONE_WITH_CONCERNS 50a0cc5 (shared_list_reads 101, api unit 262, integration 69; pgTAP not RED-first)
Task 3: review (opus) → Needs fixes: I1 mask_place test vacuous (seed places have created_by null); I2 block "either way" only tests viewer-is-blocked
- Ruling R11: search_shared_lists excludes flagged owners except for the owner themself — matches Phase 5 Discover (flagged hidden even from followers) — cost if wrong: followers of a flagged account can't find its lists by search (links still work).
Task 3: minor (deferred): search_shared_lists scans every active list per query, no index, no query-length cap (fine at MVP scale)
Task 3: fix round 1 dispatched (resume implementer)
Task 3: fix round 1 DONE fc316bd (shared_list_reads 110; RED shown for R11)
Task 3: fix round 1/5 (4 addressed, 0 open); commits 50a0cc5..fc316bd
Task 3: complete (commits 4a32eae..fc316bd, review clean)
Task 3: minor (deferred): masked-place test covers 4 of 6 mask_place fields
- Ruling R12: a flagged owner's active list still opens by link for anyone (flagging hides from search, Discover and counts, not from people the owner sent a link to) — "anyone with the link" — cost if wrong: one predicate in _visible_list.
Task 4: dispatched (base fc316bd, sonnet)
Task 4: implementer DONE_WITH_CONCERNS 44a5ff5 (mobile 1203; only You tests RED-first; /lists arrives in T5)
Task 4: review (opus) → spec ❌ (weight 800 rendered as 700 in 3 places; no-location scan misses new files) + Important: RestaurantGroup can't express per-row openability (Task 6 needs can_open) 
- Ruling R13: before the first share the link preview shows no Live pill (it is a preview; the server may add -2 or a private ending); after sharing it shows the real link with Live — Review Focus 3 "preview matches server" can't hold for clashes/private owners — cost if wrong: small visual change.
- Ruling R14: Copy/Send stay disabled until the owner's lists have loaded (a failed load counts as loaded with none), so a re-share never silently renames an existing list to a default title — cost if wrong: a brief disabled state.
Task 4: fix round 1 dispatched (resume implementer; folds minors 1,3,4,5,6,8)
Task 4: fix round 1 DONE b4a9eb6 (mobile 1236; RED 18 shown)
Task 4: fix round 1/5 (11 addressed, 0 open); commits 44a5ff5..b4a9eb6
Task 4: complete (commits fc316bd..b4a9eb6, review clean)
Task 4: minor (deferred): you.test.tsx pull-to-refresh emits 9 act() warnings (pre-Phase 6, you.tsx:80-90)
Task 5: dispatched (base b4a9eb6, sonnet)
Task 5: interrupted by usage limit + container restart (tree clean); resumed same implementer 2026-12-06
Phase 5 merged to main by fast-forward (59fe618..cd5864b) on Josie's OK 2026-12-06 ("continue on and merge phase 5"); phase-6-sharing already contains main, so no rebase needed.
- Ruling R15: update CLAUDE.md "Current status" (Phase 5 merged 2026-12-06) on phase-6-sharing after Task 5 commits, not on main directly — avoids a second push to main and a working-tree clash with the running builder — cost if wrong: main's CLAUDE.md says "not merged" until Phase 6 merges.
Task 5: implementer DONE be1a571 (mobile 1256; RED missing module); CLAUDE.md status commit 6d8dfb9
Task 5: review (opus) → Needs fixes: ViewToggle doesn't match MyList board (shared with T6); edit Save double-submit (state-only guard); getMyLists failure swallowed (links vanish, wrong empty state)
- Ruling R16: new copy `No picks match yet.` (Your list empty) and reusing `This list isn’t available.` for an unknown id on the edit screen (with Back, not Try again) — added to Decisions for Josie in Task 9 — cost if wrong: copy tweak.
Task 5: fix round 1 dispatched (resume implementer; folds minors)
Task 5: fix round 1 DONE 4f18ae2 (mobile 1263; RED 7 shown)
Task 5: fix round 1/5 (8 addressed, 1 open: double-submit test doesn't exercise the ref; new: 48.5% grid cell wraps under ~374 pt [Important], header Share active on bad link [Minor]); commits 6d8dfb9..4f18ae2
- Ruling R17: the double-submit test must call the captured onPress twice inside one act with a deferred update promise (fails without the ref) — a test that can't fail proves nothing — cost if wrong: one test file.
Task 5: fix round 2 dispatched (resume implementer)
Task 5: fix round 2 DONE cf49e13 (mobile 1264; grid + double-submit tests RED first)
Task 5: fix round 2/5 (3 addressed, 0 open); commits 4f18ae2..cf49e13
Task 5: complete (commits b4a9eb6..cf49e13 excl. controller 6d8dfb9, review clean)
Task 6: dispatched (base cf49e13, sonnet)
Task 6: implementer DONE_WITH_CONCERNS cf49392 (mobile 1299; RED missing module)
Task 6: review (opus) → Needs fixes: slug not validated before the request (%00 → error state); Back dead on a cold link open; owner view stale after Edit list
- Ruling R18: the owner's own list shows no save bookmark on their own dishes (saving your own pick is meaningless) — cost if wrong: one condition.
- Ruling R19: Map view on a shared list shows only the toggle and the map (no header/note) so the map fills the screen — implementer call, accepted — listed for Josie — cost if wrong: layout tweak.
- Ruling R20: directions failure reuses the friendly `unknown` copy (no new string) — cost if wrong: none.
Task 6: fix round 1 dispatched (resume implementer; folds minors)
Task 6: fix round 1 DONE b45195d (mobile 1307; RED by stash, 8 failing)
Task 6: fix round 1/5 (9 addressed, 0 open); commits cf49392..b45195d
Task 6: complete (commits cf49e13..b45195d, review clean)
Task 6: minor (deferred, fix before merge): SharedListHeader by-line→title gap 6 vs board 14 (wrap title+meta in a gap-6 view); meta row gap 10 vs 8; note text colour bone vs board #E6DFD5 (token honorable?); Turn link on ghost vs "outline"
Task 6: minor (deferred): failed reload on focus is silent (stale list stays); reload also fires returning from pick/profile; pins not re-framed after edit (fitKey = slug)
Task 7: dispatched (base b45195d, sonnet)
Task 7: implementer DONE_WITH_CONCERNS d17d42d (web unit 38, e2e 24/24; RED shown). CTAs inert until Task 8 (expected)
Task 7: review (opus) → Needs fixes: 1 Important (preview image reads the list twice, sequentially, via generateImageMetadata) + 10 Minor. Fix round 1 NOT started — handed off to the next session (docs/handoff/2026-12-06-phase-6-handoff.md).
- Ruling R21: web note and map-bar text use the `honorable` token (#E6DFD5) as the WebList/WebMap/WebDesktop boards do, not `bone` as the Task 7 brief said — the canvas is the visual source of truth — cost if wrong: one token.
- Ruling R22: the owner of a turned-off list gets the web 404 too (the web reads anonymously); they turn it back on in the app — cost if wrong: owner-only web view later.
- Ruling R23: Task 8's signed-in browser re-read must treat a null result (blocked either way) as not-found and replace the page with the 404 state — otherwise a signed-in blocked viewer sees the list from the anonymous server render — cost if wrong: none.
Session paused 2026-12-06 at Josie's request; handoff written.
Session 2026-12-06 (new cloud session): ledger rebuilt; setup done (install, db:start, env:local; a Playwright browser shim in the session scratchpad).
Task 7: fix round 1 dispatched (fresh sonnet builder, original context gone; base d112bf3; findings in task-7-fix-round-1.md)
Task 7: fix round 1 DONE_WITH_CONCERNS 8ca4b6b..a1075dc (web unit 45, e2e 26/26; findings 3/8/9 tests not RED-first; loadAdditionalAsset internal → imageText drops unsupported chars)
Task 7: fix round 1 re-review dispatched (opus, d112bf3..a1075dc)
Task 7: fix round 1/5 (7 addressed, 2 open — F2 allow-list admits ~324 code points the bundled fonts lack (→ Google fetch); F8 lineClamp ignored on display:flex in Satori; new minor: tile-error count never resets; commits d112bf3..a1075dc)
- Ruling R24: font-load failure draws the applicable card (list card) in next/og's default font rather than always the brand card — reviewer checked Geist coverage ≈ bundled fonts, no new network exposure — cost if wrong: none.
Task 7: fix round 2 dispatched (resume implementer: F2, F8, tile-error reset, plan overview mention)
Task 7: fix round 2 DONE 8176d83 (web unit 48, e2e 26/26; RED 387 missing code points; tile reset RED first); re-review dispatched (opus, a1075dc..8176d83)
Task 7: fix round 2/5 (4 addressed, 0 open; commits a1075dc..8176d83)
Task 7: complete (commits b45195d..8176d83, review clean)
Task 7: minor (deferred, fix before merge): og.ts allow-list keeps ƒ (U+0192) and ə (U+0259) whose uppercase forms (Ƒ, Ə) Manrope lacks — uppercased place/eyebrow text can still fetch a font; drop them or make the cmap test check toLocaleUpperCase in Manrope
Task 7: minor (deferred, fix before merge): preview title uses display:flex with lineClamp 2 — clamp ignored by Satori (mitigated by TITLE_LIMIT 60)
Task 7: minor (deferred): src/lib/cmap.ts is test-only but lives in src/lib; ListMap fitKey ignores canvas size so a phone rotation doesn't refit; tile-error reset covered by unit test only
Task 8: dispatched (base 8176d83, sonnet) with R23
Task 8: implementer DONE_WITH_CONCERNS 728622c (web unit 58, e2e 38/38; RED shown; R23 unit + e2e both directions)
- Ruling R25: signed-in viewers don't see the join banner, join section or map-bar join prompt (they already have an account) — implementer call, accepted — cost if wrong: one condition.
Task 8: review dispatched (opus, 8176d83..728622c)
Task 8: review (opus) → spec ❌ (unpinned copy `Use 3 to 30 letters…`; no R18 test) + Important: suggest-username duplicated from mobile; focus never returns to Digit 1 after a wrong code
- Ruling R26: the web join's invalid-handle message reuses the mobile copy `Letters, numbers and underscores, 3–30 characters.` — no new copy — cost if wrong: none.
- Ruling R27: a failed pending save/follow after joining still lands with `You’re in.` (truthful; no new error copy) — listed for Josie as a possible later notice — cost if wrong: a person may not notice a save didn't happen.
Task 8: minor (deferred): /join done card (unsafe next) ignores the action result and has no way onward; ListBody.tsx ~330 lines (could extract useListSession); log-in e2e waits 31 s for the local code limit
Task 8: fix round 1 dispatched (resume implementer; S1 S2 I1 I2 + minors M1 M4–M9)
Task 8: fix round 1 DONE 778a25f (core 174, mobile onboarding 96, web unit 58, e2e 42; RED 6/7 shown)
Task 8: fix round 1 re-review dispatched (opus, 728622c..778a25f)
Task 8: fix round 1/5 (11 addressed, 0 open; commits 728622c..778a25f)
Task 8: complete (commits 8176d83..778a25f, review clean)
Task 8: minor (deferred): owner's failed re-read falls back to the anonymous owner flag (owner sees Save/Follow on own list); I2 focus effect also steals focus after a failed Resend; no e2e for focus returning to the opener
Task 9: dispatched (base 778a25f, sonnet)
Task 9: implementer DONE eb643f4 (all local checks green: db:test 1517, core 174, api 262, web 58, mobile 1305, integration 69, e2e 42; device steps pending an idle Mac)
Task 9: review (opus) spec ✅ quality Approved; 0 Critical/Important
Task 9: complete (commits 778a25f..eb643f4, review clean)
Task 9: minor (deferred, fix before merge): needs-from-josie row 38 (Decision 1) drops "its rows don't open picks for people it hasn't approved"; row 40 drops "Mixed case works"; row 62 (R22) says "the web doesn't know who you are" (now: page loads as a visitor); row 58 duplicates row 54's string; row 54 says "Phase 6" twice; row 36c (`Share these` hidden until Phase 6) is out of date; known-gaps R10 slug item belongs in the new "Phase 7: sharing and safety" section; build log carries a scratchpad path
Final review: dispatched (opus, cd5864b..eb643f4)
CI green at eb643f4 (checks, backend). Final review interrupted by usage limit; container restarted; resuming reviewer 2026-12-06 17:10 UTC
Final review (opus): Ready with fixes; 0 Critical/Important; 4 Minor (save_list via fields vs spec §4; owner can share a turned-off link in the app; "updated" line ignores removals; AASA pattern covers /preview). Triage: fix before merge L85 (except outline), L104, L105, L126; can wait L29, L43 (→known-gaps), L48, L59, L86, L106, L114, L120.
- Ruling R28: Save all stores the via pick/owner only when the saver can see the owner (new migration), following spec §4 rather than amending the spec — cost if wrong: one migration.
- Ruling R29: "Turn link on" stays on the ghost button — no board for it and no outline variant exists — cost if wrong: a style tweak.
- Ruling R30: the final fix wave folds all four final-review Minors (Minor 3 as a known-gaps line only) plus the fix-before-merge deferred items — cost if wrong: none.
Final fix wave: dispatched (sonnet, base eb643f4; final-fix-wave.md)
Final fix wave DONE 708da4c..16624d2 (db:test 1522, web 59, mobile 1305, e2e 42; title fix no RED, PNG checked); re-review dispatched (opus)
Final fix wave re-review (opus): A–F all addressed, 0 Critical/Important; 4 new Minor
- Parked — SharedListHeader note keeps marginTop 8 under head gap 14 (title→note 22 vs board 14) — Ruling: real, cosmetic, one line; no second fix wave per process; listed for Josie as a pre-merge touch-up — cost if wrong: 8 pt extra space above a list note.
- Parked — needs-from-josie row 58 points at row 54 for strings that are in rows 46/54 — Ruling: real docs wording; flagged in the final report so Josie isn't misled — cost if wrong: a confusing row.
- Parked — needs-from-josie row 36c says `Share these` opens the Share hub on First landing (it opens Share a list with the chip's filter, on You and the profile map) — Ruling: same as above — cost if wrong: a confusing row.
- Parked — spec §5.3 reads as if Android App Links also exclude /preview (only the Apple file does) — Ruling: wording only; image fetches aren't navigations — cost if wrong: none.
Final review: out-of-scope (deferred): spec §4 saves row still says "only through save_dish / unsave_dish" (save_list writes saves since Task 3); ops runbook's first save_list bullet still states the old via rule (amended by the next bullet)
Phase 6 finished 2026-12-06: whole-branch review and its fix wave done, branch pushed. Waiting on Josie's OK to merge into main. Device checks pending an idle Mac.

Merged into `main` 2026-12-07 (fast-forward 2277cda..9605170) after merging main's Overture places switch into the branch; all local checks and CI green.
Domain swap and the SharedListHeader note spacing (marginTop dropped, title→note now 14 as on the board) done in 0c4cbcf on branch domain-finalmeal-app; Opus review approved.
