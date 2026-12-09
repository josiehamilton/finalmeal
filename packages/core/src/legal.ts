import { linkOrigin } from './links';

/** The one support address, on every legal page and in the app. */
export const SUPPORT_EMAIL = 'hello@finalmeal.app';

export const LEGAL_PATHS = {
  privacy: '/privacy',
  terms: '/terms',
  help: '/help',
  deleteAccount: '/delete-account',
} as const;

/** `<origin>/privacy` and friends. Local stacks pass their own origin. */
export function legalUrl(page: keyof typeof LEGAL_PATHS, origin: string = linkOrigin()): string {
  return `${origin}${LEGAL_PATHS[page]}`;
}

/** When the legal text was last changed (ISO date). The pages show it as `8 December 2026`. */
export const LEGAL_UPDATED = '2026-12-08';

/** The cities credit (GeoNames, CC BY 4.0), as scripts/import-cities.mjs words it. */
export const GEONAMES_CREDIT = 'City data © GeoNames (CC BY 4.0)';

/** The places credit line, as in docs/third-party/overture-places-NOTICE.txt. */
export const OVERTURE_CREDIT = 'Places data © Overture Maps Foundation (overturemaps.org)';

/** What the About screen and the web footer credit. */
export const CREDITS: { title: string; body: string }[] = [
  {
    title: 'Places',
    body: `${OVERTURE_CREDIT}. Source datasets are licensed under Apache 2.0, CDLA Permissive 2.0 and CC0.`,
  },
  { title: 'Cities', body: GEONAMES_CREDIT },
  {
    title: 'Maps',
    body: 'Map tiles by OpenFreeMap, OpenMapTiles data, © OpenStreetMap contributors',
  },
];
