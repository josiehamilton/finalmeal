import type { SharedListPick, SharedListView } from '@finalmeal/api';
import { displayLink, listCountsLabel, listUrl } from '@finalmeal/core';

const TITLE_LIMIT = 60;

/**
 * Text for the preview image. Satori goes to the network while it draws for any character the
 * bundled fonts lack (a picture for each emoji from a CDN, a Noto Sans file from Google Fonts for
 * anything else, with no timeout, sending the list's text along). So only characters present in
 * all four bundled text fonts (Newsreader 300 italic and 400, Manrope 400 and 700) are drawn; the
 * rest are left out of the image (the page itself still shows them). The ranges below are the
 * fonts' shared coverage; `og.test.ts` checks them against the font files' cmaps.
 */
const DRAWABLE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x20, 0x7e],
  [0xa0, 0x113],
  [0x116, 0x12b],
  [0x12e, 0x131],
  [0x134, 0x137],
  [0x139, 0x13e],
  [0x141, 0x148],
  [0x14a, 0x14d],
  [0x150, 0x17e],
  [0x1a0, 0x1a1],
  [0x1af, 0x1b0],
  [0x218, 0x21b],
  [0x2c6, 0x2c7],
  [0x2d8, 0x2dd],
  [0x1e80, 0x1e85],
  [0x1e9e, 0x1e9e],
  [0x1ea0, 0x1ef9],
  [0x2013, 0x2014],
  [0x2018, 0x201a],
  [0x201c, 0x201e],
  [0x2020, 0x2022],
  [0x2026, 0x2026],
  [0x2030, 0x2030],
  [0x2039, 0x203a],
  [0x2044, 0x2044],
  [0x20ab, 0x20ac],
  [0x2122, 0x2122],
];
const hex = (n: number) => `\\u{${n.toString(16)}}`;
const UNDRAWABLE = new RegExp(
  `[^${DRAWABLE_RANGES.map(([from, to]) => `${hex(from)}-${hex(to)}`).join('')}]`,
  'gu',
);
export function imageText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u2010-\u2012]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(UNDRAWABLE, '')
    .replace(/ {2,}/g, ' ')
    .trim();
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
        ? `${letters
            .slice(0, TITLE_LIMIT - 1)
            .join('')
            .trimEnd()}…`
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
