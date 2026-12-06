import { Alert } from 'react-native';
import { ApiError, promotePick, updatePick } from '@finalmeal/api';
import type { Tag } from '@finalmeal/api';
import { preparePickPhoto } from '../lib/prepare-pick-photo';
import { PLACE, RAMEN, VEGAN } from '../test-support/add-dish';
import { makePick } from '../test-support/picks';
import { initialDraft } from './add-dish';
import type { AddDishDraft } from './add-dish';
import {
  askReplaceOnPromote,
  promoteAlertCopy,
  promoteConflict,
  promoteWithDraft,
} from './promote-with-draft';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  promotePick: jest.fn(),
  updatePick: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
jest.mock('../lib/prepare-pick-photo', () => ({ preparePickPhoto: jest.fn() }));

const CLIENT = { fake: 'client' };
const mockPromote = jest.mocked(promotePick);
const mockUpdate = jest.mocked(updatePick);
const mockPrepare = jest.mocked(preparePickPhoto);
const BYTES = new ArrayBuffer(8);

const RAINY: Tag = { id: 'tp1', kind: 'personal', name: 'Rainy day', slug: 'rainy-day', featured: false };

function draft(overrides: Partial<AddDishDraft> = {}): AddDishDraft {
  return { ...initialDraft, place: PLACE, dishName: 'Tonkotsu Ramen', ...overrides };
}
const existing = (overrides = {}) =>
  makePick({ id: 'h9', tier: 'honorable', slot: null, ...overrides });

describe('promoteWithDraft', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockPromote.mockResolvedValue(makePick());
    mockUpdate.mockResolvedValue(makePick());
    mockPrepare.mockResolvedValue(BYTES);
  });

  it('promotes without a slot argument when none is given, and with one when it is', async () => {
    await promoteWithDraft(existing(), draft());
    expect(mockPromote).toHaveBeenLastCalledWith(CLIENT, 'h9');
    await promoteWithDraft(existing(), draft(), 3);
    expect(mockPromote).toHaveBeenLastCalledWith(CLIENT, 'h9', 3);
  });

  it('does not touch the pick again when the draft adds nothing', async () => {
    const result = await promoteWithDraft(existing(), draft());
    expect(result).toEqual({ photoFailed: false });
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockPrepare).not.toHaveBeenCalled();
  });

  it('merges tags (union), fills a blank note and adds the photo to a bare pick', async () => {
    const result = await promoteWithDraft(
      existing({ tags: [VEGAN, RAINY] }),
      draft({
        tags: [RAMEN, VEGAN],
        personalTags: ['Date night', ' rainy  DAY '],
        note: '  Great broth ',
        photoUri: 'file:///a.jpg',
      }),
    );
    expect(result).toEqual({ photoFailed: false });
    expect(mockPrepare).toHaveBeenCalledWith('file:///a.jpg');
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith(CLIENT, 'h9', {
      tagIds: ['t2', 't1'],
      personalTags: ['Rainy day', 'Date night'],
      note: 'Great broth',
      photo: BYTES,
    });
  });

  it('never overwrites an existing photo or note', async () => {
    await promoteWithDraft(
      existing({ note: 'Mine first', photoUrl: 'https://x/old.jpg', tags: [VEGAN] }),
      draft({ tags: [RAMEN], note: 'New words', photoUri: 'file:///new.jpg' }),
    );
    expect(mockPrepare).not.toHaveBeenCalled();
    const patch = mockUpdate.mock.calls[0]![2];
    expect(patch).toEqual({ tagIds: ['t2', 't1'], personalTags: [] });
    expect(patch).not.toHaveProperty('note');
    expect(patch).not.toHaveProperty('photo');
  });

  it('treats a whitespace-only existing note as empty', async () => {
    await promoteWithDraft(existing({ note: '   ' }), draft({ note: 'Fresh' }));
    expect(mockUpdate).toHaveBeenCalledWith(CLIENT, 'h9', expect.objectContaining({ note: 'Fresh' }));
  });

  it('skips the update when the existing pick already has everything the draft brings', async () => {
    await promoteWithDraft(
      existing({ note: 'Mine', photoUrl: 'https://x/old.jpg', tags: [RAMEN, RAINY] }),
      draft({ tags: [RAMEN], personalTags: ['rainy day'], note: 'Other', photoUri: 'file:///n.jpg' }),
    );
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('reports photoFailed and still applies the rest when the photo cannot be prepared', async () => {
    mockPrepare.mockRejectedValue(new Error('resize failed'));
    const result = await promoteWithDraft(existing(), draft({ tags: [RAMEN], photoUri: 'file:///a.jpg' }));
    expect(result).toEqual({ photoFailed: true });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate.mock.calls[0]![2]).toEqual({ tagIds: ['t1'], personalTags: [] });
  });

  it('reports photoFailed and retries without the photo when the upload fails', async () => {
    mockUpdate
      .mockRejectedValueOnce(new ApiError('timed out', 'timeout'))
      .mockResolvedValueOnce(makePick());
    const result = await promoteWithDraft(
      existing(),
      draft({ tags: [RAMEN], note: 'Great', photoUri: 'file:///a.jpg' }),
    );
    expect(result).toEqual({ photoFailed: true });
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate.mock.calls[0]![2]).toHaveProperty('photo', BYTES);
    expect(mockUpdate.mock.calls[1]![2]).toEqual({ tagIds: ['t1'], personalTags: [], note: 'Great' });
  });

  it('reports photoFailed when a photo-only update fails, with nothing else to retry', async () => {
    mockUpdate.mockRejectedValue(new ApiError('bad', 'invalid_photo'));
    const result = await promoteWithDraft(existing(), draft({ photoUri: 'file:///a.jpg' }));
    expect(result).toEqual({ photoFailed: true });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('lets a failed promote through without touching the pick', async () => {
    mockPromote.mockRejectedValue(new ApiError('full', 'final_full'));
    await expect(promoteWithDraft(existing(), draft({ tags: [RAMEN] }), 2)).rejects.toMatchObject({
      code: 'final_full',
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe('promoteConflict', () => {
  const old = (o = {}) => existing({ note: 'Old note', photoUrl: 'https://x/old.jpg', ...o });

  it('flags a new photo over an old one', () => {
    expect(promoteConflict(old({ note: null }), draft({ photoUri: 'file:///n.jpg' }))).toEqual({ photo: true, note: false });
  });
  it('flags a different note over an old one', () => {
    expect(promoteConflict(old({ photoUrl: null }), draft({ note: 'New note' }))).toEqual({ photo: false, note: true });
  });
  it('flags both', () => {
    expect(promoteConflict(old(), draft({ note: 'New', photoUri: 'file:///n.jpg' }))).toEqual({ photo: true, note: true });
  });
  it('does not flag notes that are equal once trimmed', () => {
    expect(promoteConflict(old(), draft({ note: '  Old note ' }))).toEqual({ photo: false, note: false });
  });
  it('never flags empty fields on either side', () => {
    expect(promoteConflict(existing(), draft({ note: 'New', photoUri: 'file:///n.jpg' }))).toEqual({ photo: false, note: false });
    expect(promoteConflict(existing({ note: '   ' }), draft({ note: 'New' }))).toEqual({ photo: false, note: false });
    expect(promoteConflict(old(), draft())).toEqual({ photo: false, note: false });
    expect(promoteConflict(old(), draft({ note: '   ' }))).toEqual({ photo: false, note: false });
  });
});

describe('promoteAlertCopy', () => {
  it('names the photo and note together', () => {
    expect(promoteAlertCopy({ photo: true, note: true })).toEqual({
      title: 'Use your new photo and note?',
      message: 'This dish already has a photo and note from before.',
      keep: 'Keep the old ones',
      use: 'Use the new ones',
      cancel: 'Cancel',
    });
  });
  it('names the photo alone', () => {
    expect(promoteAlertCopy({ photo: true, note: false })).toEqual({
      title: 'Use your new photo?',
      message: 'This dish already has a photo from before.',
      keep: 'Keep the old one',
      use: 'Use the new one',
      cancel: 'Cancel',
    });
  });
  it('names the note alone', () => {
    expect(promoteAlertCopy({ photo: false, note: true })).toEqual({
      title: 'Use your new note?',
      message: 'This dish already has a note from before.',
      keep: 'Keep the old one',
      use: 'Use the new one',
      cancel: 'Cancel',
    });
  });
});

describe('promoteWithDraft with replace', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockPromote.mockResolvedValue(makePick());
    mockUpdate.mockResolvedValue(makePick());
    mockPrepare.mockResolvedValue(BYTES);
  });
  const old = () => existing({ note: 'Mine', photoUrl: 'https://x/old.jpg' });
  const fresh = () => draft({ note: 'New words', photoUri: 'file:///new.jpg' });

  it('replaces the note and uploads the photo when replace is true', async () => {
    const result = await promoteWithDraft(old(), fresh(), 2, { replace: true });
    expect(result).toEqual({ photoFailed: false });
    expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h9', 2);
    expect(mockPrepare).toHaveBeenCalledWith('file:///new.jpg');
    expect(mockUpdate).toHaveBeenCalledWith(CLIENT, 'h9', {
      tagIds: [],
      personalTags: [],
      note: 'New words',
      photo: BYTES,
    });
  });

  it('keeps today’s behaviour when replace is false or missing', async () => {
    await promoteWithDraft(old(), fresh(), undefined, { replace: false });
    await promoteWithDraft(old(), fresh());
    expect(mockPrepare).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('still fills a field that does not conflict when replacing', async () => {
    await promoteWithDraft(existing({ note: 'Mine' }), fresh(), undefined, { replace: true });
    expect(mockUpdate).toHaveBeenCalledWith(
      CLIENT,
      'h9',
      expect.objectContaining({ note: 'New words', photo: BYTES }),
    );
  });
});

describe('promoteWithDraft with replace and a photo that cannot be prepared', () => {
  it('still replaces the note, reports photoFailed and sends no photo', async () => {
    jest.resetAllMocks();
    mockPromote.mockResolvedValue(makePick());
    mockUpdate.mockResolvedValue(makePick());
    mockPrepare.mockRejectedValue(new Error('resize failed'));
    const result = await promoteWithDraft(
      existing({ note: 'Mine', photoUrl: 'https://x/old.jpg' }),
      draft({ note: 'New words', photoUri: 'file:///new.jpg' }),
      undefined,
      { replace: true },
    );
    expect(result).toEqual({ photoFailed: true });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    const patch = mockUpdate.mock.calls[0]![2];
    expect(patch).toEqual({ tagIds: [], personalTags: [], note: 'New words' });
    expect(patch).not.toHaveProperty('photo');
  });
});

describe('promoteAlertButtons', () => {
  it('puts Cancel first so it is not the main button on Android', async () => {
    const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    void askReplaceOnPromote(
      existing({ note: 'Mine', photoUrl: 'https://x/old.jpg' }),
      draft({ note: 'New', photoUri: 'file:///n.jpg' }),
    );
    const buttons = spy.mock.calls[0]![2] as { text: string }[];
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Keep the old ones', 'Use the new ones']);
    spy.mockRestore();
  });
});
