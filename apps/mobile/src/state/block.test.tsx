import { Alert } from 'react-native';
import type { AlertButton } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { ApiError, blockUser, friendlyMessage, unblockUser } from '@finalmeal/api';
import { useBlock } from './block';

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  blockUser: jest.fn(),
  unblockUser: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));

const person = { id: 'u-ari', username: 'arimitchell' };
function buttons(): AlertButton[] {
  return (jest.mocked(Alert.alert).mock.calls.at(-1)![2] ?? []) as AlertButton[];
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockRouter.canGoBack.mockReturnValue(true);
  jest.mocked(blockUser).mockResolvedValue(undefined);
  jest.mocked(unblockUser).mockResolvedValue(undefined);
});

describe('useBlock', () => {
  it('confirmBlock asks with the exact copy and blocks on Block', async () => {
    const { result } = await renderHook(() => useBlock());
    result.current.confirmBlock(person);
    const call = jest.mocked(Alert.alert).mock.calls[0]!;
    expect(call[0]).toBe('Block @arimitchell?');
    expect(call[1]).toBe(
      'You won’t see each other’s profiles, picks or lists, and any follows between you end. They won’t be told.',
    );
    expect(buttons().map((b) => b.text)).toEqual(['Cancel', 'Block']);
    await act(async () => buttons()[1]!.onPress?.());
    expect(blockUser).toHaveBeenCalledWith({ fake: 'client' }, 'u-ari');
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('confirmBlock alerts the friendly copy and stays on failure', async () => {
    jest.mocked(blockUser).mockRejectedValue(new ApiError('x', 'network'));
    const { result } = await renderHook(() => useBlock());
    result.current.confirmBlock(person);
    await act(async () => buttons()[1]!.onPress?.());
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(jest.mocked(Alert.alert).mock.calls.at(-1)![0]).toBe(
      friendlyMessage(new ApiError('x', 'network')),
    );
  });

  it('confirmUnblock asks with the exact copy, unblocks, then calls onDone', async () => {
    const onDone = jest.fn();
    const { result } = await renderHook(() => useBlock());
    result.current.confirmUnblock(person, onDone);
    const call = jest.mocked(Alert.alert).mock.calls[0]!;
    expect(call[0]).toBe('Unblock @arimitchell?');
    expect(call[1]).toBe(
      'They’ll be able to find you and follow you again. Old follows don’t come back.',
    );
    expect(buttons().map((b) => b.text)).toEqual(['Cancel', 'Unblock']);
    await act(async () => buttons()[1]!.onPress?.());
    expect(unblockUser).toHaveBeenCalledWith({ fake: 'client' }, 'u-ari');
    expect(onDone).toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });
});
