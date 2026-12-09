import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CREDITS,
  GEONAMES_CREDIT,
  LEGAL_PATHS,
  LEGAL_UPDATED,
  SUPPORT_EMAIL,
  legalUrl,
} from './legal';

const notice = readFileSync(
  new URL('../../../docs/third-party/overture-places-NOTICE.txt', import.meta.url),
  'utf8',
);
const noticeLine = notice.split('\n').find((line) => line.startsWith('Places data ©'));

describe('legal', () => {
  it('pins the support address and the date', () => {
    expect(SUPPORT_EMAIL).toBe('hello@finalmeal.app');
    expect(LEGAL_UPDATED).toBe('2026-12-08');
    expect(LEGAL_PATHS).toEqual({
      privacy: '/privacy',
      terms: '/terms',
      help: '/help',
      deleteAccount: '/delete-account',
    });
  });

  it('builds URLs on the link domain, or on a local origin', () => {
    expect(legalUrl('privacy')).toBe('https://finalmeal.app/privacy');
    expect(legalUrl('terms', 'http://localhost:3000')).toBe('http://localhost:3000/terms');
    expect(legalUrl('deleteAccount', 'http://localhost:3000')).toBe(
      'http://localhost:3000/delete-account',
    );
  });

  it('credits Overture with the notice file’s own line', () => {
    expect(noticeLine).toBe('Places data © Overture Maps Foundation (overturemaps.org)');
    const overture = CREDITS.find((c) => c.title === 'Places');
    expect(overture?.body).toContain(noticeLine);
  });

  it('credits GeoNames and the map sources', () => {
    expect(GEONAMES_CREDIT).toBe('City data © GeoNames (CC BY 4.0)');
    expect(CREDITS.find((c) => c.title === 'Cities')?.body).toBe(GEONAMES_CREDIT);
    const map = CREDITS.find((c) => c.title === 'Maps');
    expect(map?.body).toContain('OpenFreeMap');
    expect(map?.body).toContain('OpenMapTiles');
    expect(map?.body).toContain('© OpenStreetMap contributors');
  });
});
