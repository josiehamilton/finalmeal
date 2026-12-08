import { describe, expect, it } from 'vitest';
import { APP_IDS } from './app-ids';

describe('app ids', () => {
  it('has the real bundle id, package and scheme', () => {
    expect(APP_IDS).toEqual({
      iosBundleId: 'app.finalmeal',
      androidPackage: 'app.finalmeal',
      scheme: 'finalmeal',
    });
  });
});
