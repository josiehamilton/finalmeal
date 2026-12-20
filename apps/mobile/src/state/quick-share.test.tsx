import { act, renderHook } from '@testing-library/react-native';
import { Share } from 'react-native';
import { ApiError, getMyLists, shareList } from '@finalmeal/api';
import type { OwnedList } from '@finalmeal/api';
import type { ListFilter } from '@finalmeal/core';
import { useQuickShare } from './quick-share';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  shareList: jest.fn(),
  getMyLists: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
jest.mock('../lib/link-origin', () => ({ appLinkOrigin: () => 'https://finalmeal.app' }));
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({ profile: jest.requireActual('../test-support/profile').makeProfile() }),
}));
const mockShareList = jest.mocked(shareList);
const mockGetLists = jest.mocked(getMyLists);

const FIVE: ListFilter = { scope: 'final_five' };
const LIST = { id: 'l1', slug: 'josies-five', title: 'Josie’s Final Meal' } as OwnedList;

describe('useQuickShare', () => {
  let sheet: jest.SpyInstance;
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetLists.mockResolvedValue([]);
    mockShareList.mockResolvedValue(LIST);
    sheet = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  });
  afterEach(() => sheet.mockRestore());

  it('shares a new list with the default title, then opens the system sheet', async () => {
    const { result } = await renderHook(() => useQuickShare());
    await act(async () => {
      await result.current.share(FIVE);
    });
    expect(mockShareList).toHaveBeenCalledTimes(1);
    const [client, args] = mockShareList.mock.calls[0]!;
    expect(client).toEqual({ fake: 'client' });
    expect(args.filter).toEqual(FIVE);
    expect(args.title).toMatch(/Josie/);
    const link = 'https://finalmeal.app/l/josies-five';
    expect(sheet).toHaveBeenCalledWith({
      message: `${LIST.title} on Final Meal: ${link}`,
      url: link,
    });
    expect(result.current.error).toBeNull();
  });

  it('keeps the current title of a list that already exists, so it is not renamed', async () => {
    mockGetLists.mockResolvedValue([
      { ...LIST, title: 'My five, renamed', filter: FIVE, isActive: true },
    ]);
    const { result } = await renderHook(() => useQuickShare());
    await act(async () => {
      await result.current.share(FIVE);
    });
    expect(mockShareList).toHaveBeenCalledWith(
      { fake: 'client' },
      { filter: FIVE, title: 'My five, renamed' },
    );
  });

  it('keeps the title of the oldest active list when several match', async () => {
    mockGetLists.mockResolvedValue([
      { ...LIST, title: 'Newer', filter: FIVE, isActive: true, createdAt: '2026-12-02T00:00:00Z' },
      { ...LIST, title: 'Older', filter: FIVE, isActive: true, createdAt: '2026-12-01T00:00:00Z' },
    ]);
    const { result } = await renderHook(() => useQuickShare());
    await act(async () => {
      await result.current.share(FIVE);
    });
    expect(mockShareList).toHaveBeenCalledWith(
      { fake: 'client' },
      { filter: FIVE, title: 'Older' },
    );
  });

  it('does not share when the lists lookup fails', async () => {
    mockGetLists.mockRejectedValue(new ApiError('limit', 'list_limit'));
    const { result } = await renderHook(() => useQuickShare());
    await act(async () => {
      await result.current.share(FIVE);
    });
    expect(mockShareList).not.toHaveBeenCalled();
    expect(sheet).not.toHaveBeenCalled();
    expect(result.current.error).toBe('You’ve made a lot of lists today. Try again tomorrow.');
  });

  it('ignores a second press while one is in flight', async () => {
    let finish: (l: OwnedList) => void = () => undefined;
    mockShareList.mockReturnValue(new Promise<OwnedList>((r) => (finish = r)));
    const { result } = await renderHook(() => useQuickShare());
    let first: Promise<boolean> = Promise.resolve(true);
    await act(async () => {
      first = result.current.share(FIVE);
    });
    expect(result.current.busy).toBe(true);
    await act(async () => {
      await result.current.share(FIVE);
    });
    expect(mockShareList).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish(LIST);
      await first;
    });
    expect(result.current.busy).toBe(false);
    expect(sheet).toHaveBeenCalledTimes(1);
  });

  it('shows the friendly message when sharing fails, and opens no sheet', async () => {
    mockShareList.mockRejectedValue(new ApiError('limit', 'list_limit'));
    const { result } = await renderHook(() => useQuickShare());
    await act(async () => {
      await result.current.share(FIVE);
    });
    expect(result.current.error).toBe('You’ve made a lot of lists today. Try again tomorrow.');
    expect(sheet).not.toHaveBeenCalled();
    expect(result.current.busy).toBe(false);
  });

  it('does not treat a dismissed sheet as an error', async () => {
    sheet.mockResolvedValue({ action: 'dismissedAction', activityType: undefined });
    const { result } = await renderHook(() => useQuickShare());
    await act(async () => {
      await result.current.share(FIVE);
    });
    expect(result.current.error).toBeNull();
  });
});
