import { act, renderHook } from '@testing-library/react-native';
import { ApiError, reportContent } from '@finalmeal/api';
import { useReport } from './report';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  reportContent: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));

const target = { type: 'list' as const, id: 'l1' };
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(reportContent).mockResolvedValue(undefined);
});

describe('useReport', () => {
  it('does nothing without a reason', async () => {
    const { result } = await renderHook(() => useReport(target));
    await act(async () => result.current.send());
    expect(reportContent).not.toHaveBeenCalled();
  });

  it('sends the reason, with blank details as null, and marks it sent', async () => {
    const { result } = await renderHook(() => useReport(target));
    await act(async () => result.current.setReason('other'));
    await act(async () => result.current.setDetails('   '));
    await act(async () => result.current.send());
    expect(reportContent).toHaveBeenCalledWith(
      { fake: 'client' },
      { targetType: 'list', targetId: 'l1', reason: 'other', details: null },
    );
    expect(result.current.sent).toBe(true);
  });

  it('caps the details at 500 characters', async () => {
    const { result } = await renderHook(() => useReport(target));
    await act(async () => result.current.setDetails('a'.repeat(600)));
    expect(result.current.details).toHaveLength(500);
  });

  it('keeps the friendly error and allows another try', async () => {
    jest.mocked(reportContent).mockRejectedValueOnce(new ApiError('x', 'report_limit'));
    const { result } = await renderHook(() => useReport(target));
    await act(async () => result.current.setReason('spam'));
    await act(async () => result.current.send());
    expect(result.current.error).toBe('You’ve sent a lot of reports today. Try again tomorrow.');
    expect(result.current.sent).toBe(false);
    await act(async () => result.current.send());
    expect(result.current.sent).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('sends once when send is called twice before the first answer', async () => {
    let release: () => void = () => {};
    jest.mocked(reportContent).mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    const { result } = await renderHook(() => useReport(target));
    await act(async () => result.current.setReason('spam'));
    await act(async () => {
      void result.current.send();
      void result.current.send();
    });
    await act(async () => release());
    expect(reportContent).toHaveBeenCalledTimes(1);
  });
});
