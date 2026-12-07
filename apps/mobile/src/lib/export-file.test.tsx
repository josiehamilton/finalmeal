import { act, renderHook } from '@testing-library/react-native';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ApiError, exportMyData } from '@finalmeal/api';
import { makeExport } from '../test-support/export';
import { saveAndShareExport, useDownloadMyData } from './export-file';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  exportMyData: jest.fn(),
}));
jest.mock('./supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
jest.mock('./link-origin', () => ({ appLinkOrigin: () => 'https://finalmeal.app' }));
const mockExport = jest.mocked(exportMyData);
const mockShare = jest.mocked(Sharing.shareAsync);
const mockFile = jest.mocked(File);

describe('saveAndShareExport', () => {
  beforeEach(() => jest.clearAllMocks());

  it('writes pretty JSON to the cache folder and shares that file as JSON', async () => {
    const data = makeExport();
    await saveAndShareExport(data, 'final-meal-josiehamilton-2026-12-07.json');
    const file = mockFile.mock.results[0]?.value as {
      uri: string;
      write: jest.Mock;
      create: jest.Mock;
    };
    expect(file.create).toHaveBeenCalledWith({ overwrite: true });
    expect(mockFile).toHaveBeenCalledWith(
      expect.anything(),
      'final-meal-josiehamilton-2026-12-07.json',
    );
    expect(file.write).toHaveBeenCalledWith(JSON.stringify(data, null, 2));
    expect(mockShare).toHaveBeenCalledWith(file.uri, {
      mimeType: 'application/json',
      UTI: 'public.json',
      dialogTitle: 'Your Final Meal data',
    });
  });
});

describe('useDownloadMyData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: new Date(2026, 11, 7, 12, 0, 0) });
    mockExport.mockResolvedValue(makeExport());
  });
  afterEach(() => jest.useRealTimers());

  it('exports with the link origin, then shares final-meal-<username>-<date>.json', async () => {
    const { result } = await renderHook(() => useDownloadMyData());
    await act(async () => {
      await result.current.download();
    });
    expect(mockExport).toHaveBeenCalledWith({ fake: 'client' }, 'https://finalmeal.app');
    expect(mockFile).toHaveBeenCalledWith(
      expect.anything(),
      'final-meal-josiehamilton-2026-12-07.json',
    );
    expect(mockShare).toHaveBeenCalledWith(
      'file:///cache/final-meal-josiehamilton-2026-12-07.json',
      expect.objectContaining({ mimeType: 'application/json' }),
    );
    expect(result.current.busy).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('names the file after the username in the export itself', async () => {
    mockExport.mockResolvedValue(
      makeExport({ profile: { ...makeExport().profile, username: 'someoneelse' } }),
    );
    const { result } = await renderHook(() => useDownloadMyData());
    await act(async () => {
      await result.current.download();
    });
    expect(mockFile).toHaveBeenCalledWith(
      expect.anything(),
      'final-meal-someoneelse-2026-12-07.json',
    );
  });

  it('is busy while preparing, and a second call in the same moment does nothing', async () => {
    let finish: (() => void) | undefined;
    mockExport.mockReturnValue(new Promise((resolve) => (finish = () => resolve(makeExport()))));
    const { result } = await renderHook(() => useDownloadMyData());
    await act(async () => {
      void result.current.download();
      void result.current.download();
    });
    expect(mockExport).toHaveBeenCalledTimes(1);
    expect(result.current.busy).toBe(true);
    await act(async () => finish?.());
    expect(result.current.busy).toBe(false);
    expect(mockShare).toHaveBeenCalledTimes(1);
  });

  it('shows the friendly copy when the daily limit is reached, and clears it on the next try', async () => {
    mockExport.mockRejectedValueOnce(new ApiError('limit', 'export_limit'));
    const { result } = await renderHook(() => useDownloadMyData());
    await act(async () => {
      await result.current.download();
    });
    expect(result.current.error).toBe(
      'You’ve downloaded your data a few times today. Try again tomorrow.',
    );
    expect(mockShare).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.download();
    });
    expect(result.current.error).toBeNull();
    expect(mockShare).toHaveBeenCalledTimes(1);
  });

  it('shows friendly copy when saving or sharing fails', async () => {
    mockShare.mockRejectedValueOnce(new TypeError('Network request failed'));
    const { result } = await renderHook(() => useDownloadMyData());
    await act(async () => {
      await result.current.download();
    });
    expect(result.current.error).toBe('Can’t reach the kitchen right now.');
    expect(result.current.busy).toBe(false);
  });
});
