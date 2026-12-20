# Easier sharing in the app

**Goal:** make sharing a list a core, visible action instead of something tucked away on the You tab. Josie, 2026-12-20: "I need the sharing to be made easier in the app. It shouldn’t be a tucked away ability. It’s a core use case." The workflow it serves: a friend is going to New York, Josie sends her New York list, and the friend opens it on the web with its map, list and sign-up invitation (already built in Phase 6).

**Today:** You tab → `Share a list` → choose the list → `Send` (4 taps), and nothing invites sharing.
**After this plan:**
- Your five: 1 tap from the You tab, and offered right after the fifth dish is added.
- Any list: 3 taps from Home (share icon → choose → `Send`).

**Branch:** `claude/cool-knuth-zsvsi2` (from `main` at 06ede7a). **Spec:** `docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md` §5.3 Share; this plan adds to it.

## Global Constraints

- All `CLAUDE.md` rules apply:
  - test first;
  - the spec changes in the same commit as the behaviour;
  - Markdown is edited by hand, never run through Prettier;
  - commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and the session line the controller gives.
- **Reuse, don't rebuild.**
  - Links come from `shareList` in `packages/api` (sharing the same list twice gives the same link).
  - Titles come from `defaultListTitle` in `packages/core`.
  - The system sheet message is the one the Share a list screen already sends: `${title} on Final Meal: ${link}`, with `url: link`.
  - Errors show `friendlyMessage(e)`.
- **New copy (exact; listed for Josie as P8-20):**
  - The prompt after the fifth dish:
    - title `Your Final Meal is set.`
    - body `Know someone who needs a recommendation? Send them your five.`
    - primary button `Share your Final Meal`
    - secondary text button `Not now`
  - The share icon on the Final Meal section of the You tab: accessibility label `Share your Final Meal`.
  - The share icon in the Home header: accessibility label `Share a list`.
- Icons: the existing `share` icon, in the brand's colours (no new accent colours).
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck` and the affected tests pass before each commit.

## Task 1: Share a list in one step

**Files:**
- `apps/mobile/src/state/quick-share.ts` (new) + its test
- `apps/mobile/app/(app)/(tabs)/you.tsx` (+ test if one exists, otherwise a focused new one)
- `apps/mobile/app/(app)/share/list.tsx` only if its send code is moved into the shared hook

1. `useQuickShare()` returns `{ busy, error, share(filter) }`. `share`:
   - makes or reuses the list's link with `shareList(getSupabase(), { filter, title: defaultListTitle(...) })`;
   - opens the system share sheet with the existing message format;
   - runs one call at a time.
   A failure sets `error` to `friendlyMessage(e)`; a cancelled sheet is not an error. If the Share a list screen's own send code can use the same function without changing its behaviour, move it there so the two never drift.
2. You tab: when the `Final Meal` tab is selected and the person has at least one Final pick, show a share icon at the right of the tab row (or of the Final Meal section's heading, whichever the current layout has room for). Its accessibility label is `Share your Final Meal`, and it calls `share({ scope: 'final_five' })`. It shows a small spinner while busy and the error under the row.
3. Tests:
   - the hook calls `shareList` with the five's filter and default title, then `Share.share` with the right message;
   - a second press while busy does nothing;
   - an error shows the friendly message;
   - the icon is hidden with no Final picks.

## Task 2: Offer to share when the fifth dish is added

**Files:**
- `apps/mobile/app/(app)/add/index.tsx` and `apps/mobile/app/(app)/add/swap.tsx` (the save paths)
- a new route `apps/mobile/app/(app)/share/five-set.tsx` (a modal screen) + its test
- the `(app)` layout if the route needs a modal presentation

1. When a save makes the person's Final count go from 4 to 5, open `/share/five-set` after the Add flow closes. That means a new Final pick, or an Honorable promoted to Final. The Add screen already knows the count (`finalCount`). Swapping one Final for another keeps it at 5 and does **not** show it.
2. `five-set` shows:
   - the skull mark;
   - title `Your Final Meal is set.`;
   - body `Know someone who needs a recommendation? Send them your five.`;
   - primary `Share your Final Meal`, which calls `useQuickShare().share({ scope: 'final_five' })` and closes the screen once the sheet is done;
   - text button `Not now`, which closes it.
   Use the existing modal or sheet styling (e.g. the onboarding or Share screens' components); no new colours.
3. Shown at most once per time the five are filled. If the person later removes a Final and fills it again, it can show again, which is fine.
4. Tests:
   - the prompt opens after the fifth Final;
   - it does not open after the first to fourth, after an Honorable, or after a swap;
   - `Share your Final Meal` calls the hook;
   - `Not now` closes it.

## Task 3: Share from Home

**Files:** `apps/mobile/src/components/FeedHeader.tsx` (+ `FeedHeader.test.tsx`).

1. Add a share icon to the Home (Feed) header, before Search. Its accessibility label is `Share a list` and it opens the Share hub (`/share`). With it, the New York list is 3 taps from Home: share icon → `New York` → `Send`.
2. Test: the icon opens `/share`.

## Task 4: Spec, docs and the canvas

**Files:**
- the spec §5.3
- `docs/needs-from-josie.md` (P8-20 with every new string, under Phase 8 decisions, as built)
- the README device checklist (a short "Easier sharing" section for Josie's Mac)
- the canvas: draft boards for the `five-set` prompt and the two new icons, via `design/canvas-generator/gen.py` per `CLAUDE.md` "Updating the canvas" (done by the controller)

1. Spec §5.3: the three ways in (Home icon, the five's icon on You, the prompt after the fifth dish) and that the five share opens the system sheet directly.
2. README: the device steps. Fill the fifth seat and see the prompt. Share from the You tab in one tap. Share the New York list from Home in three.

## Done means

All tasks reviewed, one whole-branch review with its fixes, CI green, then Josie decides on the merge.
