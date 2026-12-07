import { describe, expect, it, vi } from 'vitest';
import type { FinalMealClient } from '@finalmeal/api';
import { canSendReport, sendListReport } from './report-list';

const LIST = '9d2a7c10-5b3e-4f81-a6c4-0e7b1d8f3a52';

const clientWith = (error: { message: string; code?: string } | null = null) => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error });
  return { client: { rpc } as unknown as FinalMealClient, rpc };
};

describe('canSendReport', () => {
  it('needs a reason, and nothing in flight', () => {
    expect(canSendReport(null, false)).toBe(false);
    expect(canSendReport('spam', true)).toBe(false);
    expect(canSendReport('spam', false)).toBe(true);
  });
});

describe('sendListReport', () => {
  it('reports the list with the reason and trimmed details', async () => {
    const { client, rpc } = clientWith();
    const result = await sendListReport(client, LIST, 'spam', '  looks fake  ', { current: false });
    expect(result).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith('report_content', {
      p_target_type: 'list',
      p_target_id: LIST,
      p_reason: 'spam',
      p_details: 'looks fake',
    });
  });

  it('sends blank details as nothing', async () => {
    const { client, rpc } = clientWith();
    await sendListReport(client, LIST, 'other', '   ', { current: false });
    expect(rpc.mock.calls[0]![1].p_details).toBeNull();
  });

  it('ignores a second send while one is in flight, and frees the guard afterwards', async () => {
    const { client, rpc } = clientWith();
    const guard = { current: false };
    const first = sendListReport(client, LIST, 'spam', '', guard);
    const second = await sendListReport(client, LIST, 'spam', '', guard);
    expect(second).toEqual({ ok: false, message: null });
    await first;
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(guard.current).toBe(false);
  });

  it('gives friendly copy for a refusal and never throws', async () => {
    const { client } = clientWith({ message: 'report_limit', code: 'P0001' });
    const result = await sendListReport(client, LIST, 'spam', '', { current: false });
    expect(result).toEqual({
      ok: false,
      message: 'You’ve sent a lot of reports today. Try again tomorrow.',
    });
  });
});
