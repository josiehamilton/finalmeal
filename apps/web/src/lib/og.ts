import type { SharedListPick, SharedListView } from '@finalmeal/api';
import { displayLink, listCountsLabel, listUrl } from '@finalmeal/core';

const TITLE_LIMIT = 60;

/**
 * Text for the preview image. The bundled fonts cover Latin letters and common punctuation. For any
 * other character Satori would go to the network while it draws (a picture for each emoji from a
 * CDN, a font for each other script from Google Fonts, with no timeout, sending the list's text
 * along), so those are left out of the image; the page itself still shows them.
 */
const UNDRAWABLE = /[^\u0020-\u007E\u00A0-\u024F\u1E00-\u1EFF\u2010-\u2027\u2030-\u203A\u20AC]/gu;
export function imageText(text: string): string {
  return text.replace(/\s+/g, ' ').replace(UNDRAWABLE, '').replace(/ {2,}/g, ' ').trim();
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
