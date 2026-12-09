import { describe, expect, it } from 'vitest';
import { afterCallback, authProviders, oauthRedirectTo, providerName } from './oauth';

const DISH = '0b6f1a52-3c1e-4d2a-9a43-1d6f0c9a7e11';
const PICK = '5c1d3e7a-8b2f-4c60-b1d4-2e9a7f3c6b05';

describe('authProviders', () => {
  it.each([
    [undefined, []],
    ['', []],
    ['apple,google', ['apple', 'google']],
    [' google , apple ', ['apple', 'google']],
    ['google', ['google']],
    ['github,apple,apple', ['apple']],
  ])('%j gives %j', (raw, expected) => {
    expect(authProviders(raw)).toEqual(expected);
  });
});

describe('oauthRedirectTo', () => {
  it('returns to the callback with the list path and the action', () => {
    expect(
      oauthRedirectTo('https://finalmeal.app', 'josies-vancouver', {
        kind: 'save',
        dishId: DISH,
        pickId: PICK,
      }),
    ).toBe(
      `https://finalmeal.app/auth/callback?next=%2Fl%2Fjosies-vancouver&do=save.${DISH}.${PICK}`,
    );
  });
});

describe('afterCallback', () => {
  it('goes on to /join after a good exchange', () => {
    expect(afterCallback(true, '/l/josies-vancouver', 'report')).toBe(
      '/join?next=%2Fl%2Fjosies-vancouver&do=report',
    );
    expect(afterCallback(true, '/l/josies-vancouver', 'nonsense')).toBe(
      '/join?next=%2Fl%2Fjosies-vancouver&do=join',
    );
  });

  it('goes back with auth_error after a failure', () => {
    expect(afterCallback(false, '/l/josies-vancouver', null)).toBe(
      '/l/josies-vancouver?auth_error=1',
    );
  });

  it.each(['https://evil.com', '//evil.com', '/\\evil.com', '/u/x', '', null])(
    'never leaves the site for next=%j',
    (next) => {
      expect(afterCallback(false, next, null)).toBe('/?auth_error=1');
      expect(afterCallback(true, next, null)).toBe('/join?next=%2F&do=join');
    },
  );
});

describe('providerName', () => {
  it.each([
    [{ full_name: 'Jo Tester' }, { first: 'Jo', last: 'Tester' }],
    [{ name: 'Jo Van Der Tester' }, { first: 'Jo', last: 'Van Der Tester' }],
    [{ full_name: '  Jo  ' }, { first: 'Jo', last: '' }],
    [
      { full_name: '', name: 'Priya Shah' },
      { first: 'Priya', last: 'Shah' },
    ],
    [{ full_name: 42 }, null],
    [{}, null],
    [undefined, null],
  ])('%j gives %j', (meta, expected) => {
    expect(providerName(meta)).toEqual(expected);
  });

  it('keeps each part within the field limit', () => {
    const name = providerName({ full_name: `${'a'.repeat(70)} ${'b'.repeat(70)}` });
    expect(name?.first).toHaveLength(60);
    expect(name?.last).toHaveLength(60);
  });
});
