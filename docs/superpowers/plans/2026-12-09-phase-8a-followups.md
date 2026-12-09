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
