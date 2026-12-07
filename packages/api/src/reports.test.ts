import { describe, expect, it } from 'vitest';
import { reportContent } from './reports';
import { fakeClient } from './test-support/fake-client';

describe('reportContent', () => {
  it('sends the four p_ arguments', async () => {
    const { client, calls } = fakeClient(() => ({ data: 'r1' }));
    await reportContent(client, {
      targetType: 'pick',
      targetId: 'p1',
      reason: 'spam',
      details: 'looks fake',
    });
    expect(calls[0]).toMatchObject({
      name: 'report_content',
      args: {
        p_target_type: 'pick',
        p_target_id: 'p1',
        p_reason: 'spam',
        p_details: 'looks fake',
      },
    });
  });

  it('sends null details when blank or missing', async () => {
    const { client, calls } = fakeClient(() => ({ data: 'r1' }));
    await reportContent(client, { targetType: 'list', targetId: 'l1', reason: 'other' });
    await reportContent(client, {
      targetType: 'list',
      targetId: 'l1',
      reason: 'other',
      details: '   ',
    });
    expect(calls[0]?.args).toMatchObject({ p_details: null });
    expect(calls[1]?.args).toMatchObject({ p_details: null });
  });

  it('throws the backend error as an ApiError', async () => {
    const { client } = fakeClient(() => ({
      error: { message: 'report_limit', code: 'P0001' },
    }));
    await expect(
      reportContent(client, { targetType: 'pick', targetId: 'p1', reason: 'spam' }),
    ).rejects.toMatchObject({ code: 'report_limit' });
  });
});
