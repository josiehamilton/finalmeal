import type { SharedListPick, SharedListView } from '@finalmeal/api';
import { displayLink, listCountsLabel, listUrl } from '@finalmeal/core';

const TITLE_LIMIT = 60;

/**
 * Text for the preview image. Satori would fetch a picture for every emoji from a CDN while it
 * draws, so emoji are left out of the image (the page itself still shows them).
 */
export function imageText(text: string): string {
  return text.replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, '').replace(/\s+/g, ' ').trim();
}
const ROW_LIMIT = 5;

export interface OgContent {
  eyebrow: string;
  title: string;
  meta: string;
  rows: Array<{ mark: string | null; dish: string; place: string }>;
  link: string;
}

/** What the preview image says. Plain text only: Satori draws it as glyphs, never as markup. */
export function ogContent(
  list: SharedListView,
  picks: readonly SharedListPick[],
  origin: string,
): OgContent {
  const title = imageText(list.title) || 'A shared list';
  const letters = [...title];
  return {
    eyebrow: `@${imageText(list.owner.username)} shared a list`,
    // At most 60 characters in all, the ellipsis included.
    title:
      letters.length > TITLE_LIMIT
        ? `${letters.slice(0, TITLE_LIMIT - 1).join('').trimEnd()}…`
        : title,
    meta: listCountsLabel(list.pickCount, list.placeCount),
    rows: picks.slice(0, ROW_LIMIT).map((pick) => ({
      mark: pick.tier === 'final' && pick.slot !== null ? String(pick.slot) : null,
      dish: imageText(pick.dish.name),
      place: imageText(pick.place.name),
    })),
    link: displayLink(listUrl(origin, list.slug)),
  };
}
