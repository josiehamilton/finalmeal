import type { SharedListPick, SharedListView } from '@finalmeal/api';
import { seedPicks } from './seed-picks';

/** Josie's Vancouver list as the SharedList board shows it: 8 picks at 6 spots, updated 2 days before `NOW`. */
export const NOW = new Date('2026-11-26T12:00:00Z');

export function makeSharedListView(overrides: Partial<SharedListView> = {}): SharedListView {
  return {
    id: 'l1',
    slug: 'josies-vancouver',
    title: 'Josie’s Vancouver',
    note: 'Kin Kao first. Trust me.',
    isActive: true,
    updatedAt: '2026-11-24T12:00:00Z',
    owner: {
      id: 'u-josie',
      username: 'josiehamilton',
      displayName: 'Josie Hamilton',
      avatarUrl: null,
      isPrivate: false,
    },
    pickCount: 8,
    placeCount: 6,
    finalCount: 1,
    honorableCount: 7,
    viewerIsOwner: false,
    followState: 'none',
    filter: null,
    ...overrides,
  };
}

/** The eight Vancouver picks from the seed, none saved except the first. */
export function makeSharedListPicks(overrides: Partial<SharedListPick> = {}): SharedListPick[] {
  return seedPicks()
    .filter((p) => p.place.city === 'Vancouver')
    .map((p, i) => ({ ...p, note: null, canOpen: true, saved: i === 0, ...overrides }));
}
