# Add dish: ask before replacing on promote, and show chosen tags

> **For agentic workers:** Use superpowers:subagent-driven-development. Sonnet 5.5 builds, Opus 5.5 reviews. Branch `needs-decisions-add-dish`, cut from `main` at `2277cda`. Phase 6 is being built on `phase-6-sharing`; it does not touch the Add dish screen.

**Why (Josie, 2026-12-05, needs items 16 and 17):**
- **16:** When someone adds a dish they already have as an Honorable Mention, chooses Final Meal, and taps "Make it a Final Meal instead", today the new photo and note are used only if the old pick had none, so a new photo can be dropped without a word. Josie chose to ask.
- **17:** The folded "Add tags" row always says "Optional · food type, dietary, your own", even after tags are chosen. Josie chose to list the chosen tags.

## Task 1: Ask before replacing the old photo or note on promote

**Files:** `apps/mobile/src/state/promote-with-draft.ts` (+ test), `apps/mobile/app/(app)/add/index.tsx`, `apps/mobile/app/(app)/add/swap.tsx`, `apps/mobile/src/screens/add-dish.test.tsx`, `apps/mobile/src/screens/swap.test.tsx`; spec §5 Add dish flow.

**Behaviour:**
- A **conflict** is: the draft has a photo and the pick already has one, and/or the draft has a non-empty note that differs from the pick's non-empty note (compare trimmed text).
- No conflict: promote exactly as today (tags are merged; an empty photo or note on the pick is filled from the draft).
- Conflict: before anything is promoted, show a native alert. The choice covers both the photo and the note:
  - **Title:** `Use your new photo and note?` (say `photo` or `note` alone when only one conflicts: `Use your new photo?` / `Use your new note?`)
  - **Message:** `This dish already has a photo and note from before.` (or `…a photo from before.` / `…a note from before.`)
  - **Buttons:** `Keep the old ones` (or `Keep the old one`), `Use the new ones` (or `Use the new one`), and `Cancel`.
  - `Cancel` (and dismissing the alert on Android) promotes nothing and leaves the form as it was.
  - `Keep the old…`: today's behaviour (tags merged, nothing replaced).
  - `Use the new…`: tags merged; the conflicting photo and/or note is replaced by the draft's; any field without a conflict follows today's fill-if-empty rule.
- The same question is asked on both entry points: the Add screen's "Make it a Final Meal instead" and the Swap screen's promote path (when the five are full). Ask once, before `promotePick`, and pass the answer through, so a swap never asks twice.
- `promoteWithDraft(existing, draft, slot?, { replace?: boolean })`: export a pure helper `promoteConflict(existing, draft): { photo: boolean; note: boolean }` and a pure `promoteAlertCopy(conflict)` returning the title, message and button labels above, so both screens share the copy and it is unit-tested.
- Replacing a photo: check how `update_pick` and Pick edit handle a new photo (does the old storage object get removed or left?). Use the same path Pick edit uses, so behaviour matches; if Pick edit leaves the old file, note it rather than inventing cleanup.
- Photo failure handling stays as today (the promotion stands; the rest is applied; `photoFailed` shows the usual notice).

**Tests first:** pure helper tests (each conflict combination, trimmed-equal notes are not a conflict, empty fields never conflict, copy for photo/note/both); `promoteWithDraft` with `replace: true` replaces the note and uploads the photo, and with `replace: false` keeps today's behaviour; screen tests for the Add screen and the Swap screen: the alert appears only on a conflict, `Cancel` calls nothing, each choice calls `promoteWithDraft` with the right flag (mock `Alert.alert` and press the chosen button's `onPress`).

## Task 2: Show chosen tags on the folded "Add tags" row

**Files:** `apps/mobile/app/(app)/add/index.tsx`, `apps/mobile/src/screens/add-dish.test.tsx` (+ a small pure helper in `apps/mobile/src/state/add-dish.ts` with tests); spec §5 Add dish flow.

**Behaviour:**
- With no tags chosen: unchanged (`Optional · food type, dietary, your own`).
- With tags chosen: the sub-line lists them joined by ` · `, in this order: food type tags, then dietary tags, then personal tags, each group in the order chosen (e.g. `Ramen · Vegan · Rainy day`). One line, truncated with an ellipsis at the end (`numberOfLines={1}`).
- The title stays `Add tags`; the row's accessibility label becomes `Add tags, chosen: Ramen, Vegan, Rainy day` when there are tags (unchanged otherwise).
- Same colours and type as today's sub-line.

**Tests first:** helper ordering and joining (global kinds and personal; duplicates impossible by construction but harmless); screen test: after choosing tags in the inline section and folding it, the row shows the list; with none, the hint.

## Finish

- Spec §5 (Add dish flow) updated in the same change for both.
- `docs/needs-from-josie.md`: move 16 and 17 to Done when built, quoting the final copy.
- Opus review per task; whole-branch review; push; CI green; ask Josie before merging.
