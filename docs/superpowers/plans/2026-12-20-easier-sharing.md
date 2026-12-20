# Easier sharing in the app

**Goal:** make sharing a list a core, visible action instead of something tucked away on the You tab. Josie, 2026-12-20: "I need the sharing to be made easier in the app. It shouldn’t be a tucked away ability. It’s a core use case." The workflow it serves: a friend is going to New York, Josie sends her New York list, and the friend opens it on the web with its map, list and sign-up invitation (already built in Phase 6).

**Today:** You tab → `Share a list` → choose the list → `Send` (4 taps), and nothing invites sharing.
**Revised 2026-12-20 after Josie's correction:** "Not just the final meal. It’s about sharing “your picks” in a certain location that could be final meals and honorable mentions." The main action is **your picks in a city** (Final Meals and Honorable Mentions together); sharing the five stays as a smaller extra.
**After this plan:**
- **Your picks in a city:** 2 taps from Home (share icon → `New York`), and the phone's share sheet opens.
- **From the You tab:** 1 tap once a city chip is picked (`Share your New York picks`).
- **The invitation:** offered the first time someone has 3 picks in a city.
- **Your five:** 1 tap from the You tab's Final Meal section.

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
- **New copy (exact; listed for Josie as P8-20). `{City}` is the city's name as the chips show it:**
  - The Share hub's city section heading: `Your picks by city` (replaces `By city`); it moves to the top of the hub.
  - The You tab button when a city chip is selected: `Share your {City} picks` (replaces `Share these` for city chips; other chips keep `Share these`).
  - The prompt the first time someone has 3 picks in a city:
    - title `Your {City} picks`
    - body `Know someone heading to {City}? Send them where to eat.`
    - primary button `Share your {City} picks`
    - secondary text button `Not now`
  - The share icon on the Final Meal section of the You tab: accessibility label `Share your Final Meal` (Task 1, built).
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

## Task 2: Your picks by city, first and one tap

**Files:**
- `apps/mobile/app/(app)/share/index.tsx` (+ its test, or a new focused one)
- `apps/mobile/app/(app)/(tabs)/you.tsx` and `apps/mobile/src/components/ProfileMapPanel.tsx` (the `Share these` row)
- their tests

1. **Share hub:**
   - Move the city section to the top, above the `Final Meal` and `Everything` cards, and title it `Your picks by city`.
   - Show up to 6 cities, busiest first, as today's chips with counts.
   - A city chip now shares directly: it calls `useQuickShare().share(filter)` with the same filter it uses today (`filterForChip`, every tier). The phone's share sheet opens without the naming screen.
   - `See all` still opens Your lists, where a list can be renamed or given a note.
   - The other sections and cards are unchanged and still open the Share a list screen.
   - While a share is busy, show a spinner on that chip and ignore other presses. Show an error under the section.
2. **You tab:**
   - When the selected chip is a city, the `Share these` row becomes `Share your {City} picks`, with the share icon, and shares directly through the hook. That covers the list header and the Map panel's summary row.
   - Other chips (food type, tag) keep `Share these` and the Share a list screen.
3. Tests:
   - the hub shows the city section first with the new heading;
   - a city chip calls the hook with the city filter and does not navigate;
   - the You tab shows `Share your New York picks` for a city chip and shares directly;
   - a food-type chip still shows `Share these`.

## Task 3: Offer to share a city the first time it has 3 picks

**Files:**
- `apps/mobile/app/(app)/add/index.tsx` (the save path; also `swap.tsx` if a swap can add a pick in a new city)
- a new route `apps/mobile/app/(app)/share/city-prompt.tsx` (a modal screen) + its test
- a small store for "already offered" cities: AsyncStorage, the key namespaced per user, e.g. `share-prompted:<userId>`

1. After a pick saves (any tier), count the person's picks whose place is in the same city as the new pick. Use the city the picks and chips already carry. If the count is now 3 or more and this city hasn't been offered before, open `/share/city-prompt?city=<id>` after the Add flow closes, and remember the city. It is offered once per city per person on this phone.
2. The prompt shows:
   - the skull mark;
   - title `Your {City} picks`;
   - body `Know someone heading to {City}? Send them where to eat.`;
   - primary `Share your {City} picks`, which shares the city filter through the hook and closes the screen once the sheet is done;
   - text button `Not now`, which closes it.
   Use the existing modal or sheet styling; no new colours.
3. Tests:
   - it opens on the third pick in a city;
   - it does not open on the first or second;
   - it does not open again for the same city;
   - it does open for a second city;
   - `Share your {City} picks` calls the hook with the city filter;
   - `Not now` closes it;
   - a storage failure just skips the prompt.

## Task 4: Share from Home

**Files:** `apps/mobile/src/components/FeedHeader.tsx` (+ `FeedHeader.test.tsx`).

1. Add a share icon to the Home (Feed) header, before Search. Its accessibility label is `Share a list` and it opens the Share hub (`/share`). With it, the New York picks are 2 taps from Home: share icon → `New York`.
2. Test: the icon opens `/share`.

## Task 5: Spec, docs and the canvas

**Files:**
- the spec §5.3
- `docs/needs-from-josie.md` (P8-20 with every new string, under Phase 8 decisions, as built)
- the README device checklist (a short "Easier sharing" section for Josie's Mac)
- the canvas: draft boards for the Share hub's new order, the city prompt and the two new icons, via `design/canvas-generator/gen.py` per `CLAUDE.md` "Updating the canvas" (done by the controller)

1. Spec §5.3:
   - your picks by city is the main share;
   - the ways in (Home icon, the hub's city chips, the You tab's city button, the five's icon, the 3-picks prompt);
   - city chips and these buttons open the system sheet directly, and renaming happens in Your lists.
2. README device steps:
   - add a third pick in a city and see the prompt;
   - share New York from Home in two taps;
   - pick a city chip on the You tab and share in one tap;
   - share your five from the You tab.

## Done means

All tasks reviewed, one whole-branch review with its fixes, CI green, then Josie decides on the merge.
