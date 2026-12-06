import { describe, expect, it } from 'vitest';
import type { SharedListPick, SharedListView } from '@finalmeal/api';
import { resolveReread } from './reread';

const found = { list: { slug: 'x' } as SharedListView, picks: [] as SharedListPick[] };

describe('resolveReread', () => {
  it('uses the signed-in read when there is one', async () => {
    expect(await resolveReread(async () => found)).toEqual({ status: 'ok', ...found });
  });

  it('treats null (blocked either way, or turned off) as not found', async () => {
    expect(await resolveReread(async () => null)).toEqual({ status: 'missing' });
  });

  it('keeps the server render when the read fails', async () => {
    expect(
      await resolveReread(async () => {
        throw new Error('network');
      }),
    ).toEqual({ status: 'keep' });
  });
});
