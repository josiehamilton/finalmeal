import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Text } from 'react-native';
import { ApiError, addPick, getMyPicks, getPick, promotePick, updatePick } from '@finalmeal/api';
import Swap from '../../app/(app)/add/swap';
import { preparePickPhoto } from '../lib/prepare-pick-photo';
import { PLACE, RAMEN, withDraft } from '../test-support/add-dish';
import { makeFinals, makePick } from '../test-support/picks';
import { resetPickChanges, usePhotoNotice } from '../state/pick-changes';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
const mockSetOptions = jest.fn();
const mockParentSetOptions = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({
    setOptions: mockSetOptions,
    getParent: () => ({ setOptions: mockParentSetOptions }),
  }),
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual('react').useEffect(cb, [cb]),
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  addPick: jest.fn(),
  getMyPicks: jest.fn(),
  getPick: jest.fn(),
  promotePick: jest.fn(),
  updatePick: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
jest.mock('../lib/prepare-pick-photo', () => ({ preparePickPhoto: jest.fn() }));

const CLIENT = { fake: 'client' };
const mockAddPick = jest.mocked(addPick);
const mockGetPicks = jest.mocked(getMyPicks);
const mockGetPick = jest.mocked(getPick);
const mockPromote = jest.mocked(promotePick);
const mockUpdate = jest.mocked(updatePick);

const READY = { place: PLACE, dishName: 'Tonkotsu Ramen' };
async function settle() {
  await act(async () => {});
}
const row = (dish: string) => screen.getByRole('radio', { name: new RegExp(dish) });

describe('Swap', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetPickChanges();
    mockParams = {};
    mockGetPicks.mockResolvedValue(makeFinals(5));
    mockAddPick.mockResolvedValue({ pick: makePick({ slot: 4 }), photoFailed: false });
    mockPromote.mockResolvedValue(makePick({ slot: 4 }));
    mockUpdate.mockResolvedValue(makePick({ slot: 4 }));
  });

  describe('where Add was opened from', () => {
    it('returns to it after replacing a dish', async () => {
      mockParams = { from: '/feed' };
      await render(withDraft(<Swap />, READY));
      await settle();
      await fireEvent.press(row('Dish 4'));
      await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 4' }));
      await settle();
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/feed');
    });

    it('returns to the pick it was promoted from', async () => {
      mockParams = { promote: 'h9', from: '/pick/h9' };
      mockGetPicks.mockResolvedValue([
        ...makeFinals(5),
        makePick({ id: 'h9', tier: 'honorable', slot: null, dish: { id: 'dh9', name: 'Honorable Soup' } }),
      ]);
      await render(withDraft(<Swap />));
      await settle();
      await fireEvent.press(row('Dish 4'));
      await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 4' }));
      await settle();
      expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h9', 4);
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/pick/h9');
    });
  });

  it('shows the canvas copy, the incoming dish and the five finals', async () => {
    await render(withDraft(<Swap />, READY));
    await settle();
    expect(screen.getByText('Your five are full')).toBeOnTheScreen();
    expect(screen.getByText('Something has to go.')).toBeOnTheScreen();
    expect(screen.getByText('Tonkotsu Ramen')).toBeOnTheScreen();
    expect(screen.getByText('Incoming')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Pick the dish it replaces. That one moves to your Honorable Mentions — nothing is deleted.',
      ),
    ).toBeOnTheScreen();
    for (let i = 1; i <= 5; i++) expect(screen.getByText(`Dish ${i}`)).toBeOnTheScreen();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
  });

  it('shows the incoming dish as <restaurant> · <city>, not the area', async () => {
    const place = { ...PLACE, id: 'p9', name: 'Kin Kao', area: 'Main St', label: 'Main St · Vancouver' };
    await render(withDraft(<Swap />, { place, dishName: 'Khao Soi' }));
    await settle();
    expect(screen.getByText('Kin Kao · Vancouver')).toBeOnTheScreen();
    expect(screen.queryByText('Main St · Vancouver')).toBeNull();
  });

  it('keeps the button off until a row is chosen, then names the dish', async () => {
    await render(withDraft(<Swap />, READY));
    await settle();
    expect(screen.getByRole('button', { name: 'Choose one to replace' })).toBeDisabled();
    await fireEvent.press(row('Dish 4'));
    expect(row('Dish 4')).toBeChecked();
    expect(screen.getByRole('button', { name: 'Replace Dish 4' })).toBeEnabled();
    await fireEvent.press(row('Dish 2'));
    expect(row('Dish 4')).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Replace Dish 2' })).toBeEnabled();
  });

  it('adds the draft with replaceSlot and returns to You', async () => {
    await render(withDraft(<Swap />, { ...READY, note: 'Yes.', dishId: 'd9' }));
    await settle();
    await fireEvent.press(row('Dish 4'));
    await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 4' }));
    await settle();
    expect(mockAddPick).toHaveBeenCalledWith(CLIENT, {
      placeId: 'p1',
      dishId: 'd9',
      dishName: 'Tonkotsu Ramen',
      tier: 'final',
      note: 'Yes.',
      tagIds: [],
      personalTags: [],
      photo: undefined,
      replaceSlot: 4,
    });
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(app)/you');
  });

  it('saves without the photo when it cannot be prepared', async () => {
    jest.mocked(preparePickPhoto).mockRejectedValue(new Error('read failed'));
    await render(withDraft(<Swap />, { ...READY, photoUri: 'file:///a.jpg' }));
    await settle();
    await fireEvent.press(row('Dish 1'));
    await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 1' }));
    await settle();
    expect(mockAddPick).toHaveBeenCalledWith(
      CLIENT,
      expect.objectContaining({ photo: undefined, replaceSlot: 1 }),
    );
    expect(mockRouter.dismissTo).toHaveBeenCalled();
  });

  describe('the saved-without-photo notice', () => {
    function Notice() {
      return <Text testID="notice">{String(usePhotoNotice())}</Text>;
    }
    const withNotice = (draft: Parameters<typeof withDraft>[1]) => (
      <>
        {withDraft(<Swap />, draft)}
        <Notice />
      </>
    );
    const replaceDish1 = async () => {
      await fireEvent.press(row('Dish 1'));
      await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 1' }));
      await settle();
    };

    it('is raised when the upload failed after the pick was saved', async () => {
      mockAddPick.mockResolvedValue({ pick: makePick({ slot: 1 }), photoFailed: true });
      jest.mocked(preparePickPhoto).mockResolvedValue(new ArrayBuffer(8));
      await render(withNotice({ ...READY, photoUri: 'file:///a.jpg' }));
      await settle();
      expect(screen.getByTestId('notice')).toHaveTextContent('false');
      await replaceDish1();
      expect(screen.getByTestId('notice')).toHaveTextContent('true');
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(app)/you');
    });

    it('is raised when the photo cannot be prepared', async () => {
      jest.mocked(preparePickPhoto).mockRejectedValue(new Error('read failed'));
      await render(withNotice({ ...READY, photoUri: 'file:///a.jpg' }));
      await settle();
      await replaceDish1();
      expect(screen.getByTestId('notice')).toHaveTextContent('true');
    });

    it('is not raised when the photo went up', async () => {
      await render(withNotice(READY));
      await settle();
      await replaceDish1();
      expect(screen.getByTestId('notice')).toHaveTextContent('false');
    });
  });

  it('counts a duplicate after a lost connection as saved, instead of showing an error', async () => {
    mockAddPick
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockRejectedValueOnce(new ApiError('duplicate', 'duplicate_pick', { id: 'n1', tier: 'final' }));
    await render(withDraft(<Swap />, READY));
    await settle();
    await fireEvent.press(row('Dish 4'));
    await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 4' }));
    await settle();
    expect(screen.getByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    // The first attempt did save: the list now holds the dish as a Final Meal pick.
    mockGetPick.mockResolvedValue(makePick({ id: 'n1', slot: 5, dish: { id: 'd1', name: 'Tonkotsu Ramen' } }));
    await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 4' }));
    await settle();
    expect(mockAddPick).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('That dish is already on your list.')).toBeNull();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(app)/you');
  });

  it('shows friendly copy and stays when the swap fails', async () => {
    mockAddPick.mockRejectedValue(new TypeError('Network request failed'));
    await render(withDraft(<Swap />, READY));
    await settle();
    await fireEvent.press(row('Dish 5'));
    await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 5' }));
    await settle();
    expect(screen.getByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Replace Dish 5' })).toBeEnabled();
  });

  it('Cancel goes back', async () => {
    await render(withDraft(<Swap />, READY));
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('cannot be left while saving', async () => {
    let finish: (v: { pick: ReturnType<typeof makePick>; photoFailed: boolean }) => void = () => {};
    mockAddPick.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await render(withDraft(<Swap />, READY));
    await settle();
    await fireEvent.press(row('Dish 3'));
    expect(mockSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 3' }));
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    // iOS swipe-back is off while saving, so a success can never pop past where it was meant to.
    expect(mockSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 3' }));
    expect(mockAddPick).toHaveBeenCalledTimes(1);
    await act(async () => finish({ pick: makePick(), photoFailed: false }));
  });

  describe('the dish is already an honorable pick (five full)', () => {
    const honorable = () =>
      makePick({ id: 'h9', tier: 'honorable', slot: null, dish: { id: 'd1', name: 'Tonkotsu Ramen' } });
    const replaceDish4 = async () => {
      await fireEvent.press(row('Dish 4'));
      await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 4' }));
      await settle();
    };

    beforeEach(() => {
      mockAddPick.mockRejectedValue(new ApiError('duplicate', 'duplicate_pick', { id: 'h9', tier: 'honorable' }));
      mockGetPick.mockResolvedValue(honorable());
      mockGetPicks.mockResolvedValue([...makeFinals(5), honorable()]);
    });

    it('offers Make it a Final Meal instead, and promotes into the chosen slot', async () => {
      // Typed as the server's fuzzy match would see it, not as the list holds it.
      await render(withDraft(<Swap />, { ...READY, dishName: 'Tonkotsu Ramen (extra chashu)' }));
      await settle();
      await replaceDish4();
      expect(screen.getByText('That dish is already on your list.')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Make it a Final Meal instead' }));
      await settle();
      expect(mockGetPick).toHaveBeenCalledWith(CLIENT, 'h9');
      expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h9', 4);
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(app)/you');
    });

    it('offers nothing when the refusal names a Final Meal pick', async () => {
      mockAddPick.mockRejectedValue(new ApiError('duplicate', 'duplicate_pick', { id: 'f1', tier: 'final' }));
      await render(withDraft(<Swap />, READY));
      await settle();
      await replaceDish4();
      expect(screen.getByText('That dish is already on your list.')).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: 'Make it a Final Meal instead' })).toBeNull();
    });

    it('keeps what was entered: merges tags, note and photo into the promoted pick', async () => {
      jest.mocked(preparePickPhoto).mockResolvedValue(new ArrayBuffer(8));
      await render(
        withDraft(<Swap />, {
          ...READY,
          tags: [RAMEN],
          personalTags: ['Date night'],
          note: 'The broth.',
          photoUri: 'file:///a.jpg',
        }),
      );
      await settle();
      await replaceDish4();
      await fireEvent.press(screen.getByRole('button', { name: 'Make it a Final Meal instead' }));
      await settle();
      expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h9', 4);
      expect(mockUpdate).toHaveBeenCalledWith(CLIENT, 'h9', {
        tagIds: ['t1'],
        personalTags: ['Date night'],
        note: 'The broth.',
        photo: expect.any(ArrayBuffer),
      });
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(app)/you');
    });

    describe('when the pick already has a photo or note of its own', () => {
      let alertSpy: jest.SpyInstance;
      const existing = () => ({ ...honorable(), note: 'Mine', photoUrl: 'https://x/old.jpg' });
      const entered = { ...READY, tags: [RAMEN], note: 'New', photoUri: 'file:///a.jpg' };
      beforeEach(() => {
        alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        mockGetPick.mockResolvedValue(existing());
        mockGetPicks.mockResolvedValue([...makeFinals(5), existing()]);
      });
      afterEach(() => alertSpy.mockRestore());
      async function pressPromote() {
        await render(withDraft(<Swap />, entered));
        await settle();
        await replaceDish4();
        await fireEvent.press(screen.getByRole('button', { name: 'Make it a Final Meal instead' }));
        await settle();
      }
      async function choose(label: string) {
        const buttons = alertSpy.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
        await act(async () => buttons.find((b) => b.text === label)!.onPress?.());
        await settle();
      }

      it('asks first, and promotes nothing until answered', async () => {
        await pressPromote();
        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy.mock.calls[0]![0]).toBe('Use your new photo and note?');
        expect(mockPromote).not.toHaveBeenCalled();
      });

      it('ignores a second press while the question is open', async () => {
        await pressPromote();
        await fireEvent.press(screen.getByRole('button', { name: 'Make it a Final Meal instead' }));
        await settle();
        expect(alertSpy).toHaveBeenCalledTimes(1);
      });

      it('promotes nothing on Cancel', async () => {
        await pressPromote();
        await choose('Cancel');
        expect(mockPromote).not.toHaveBeenCalled();
        expect(mockRouter.dismissTo).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: 'Make it a Final Meal instead' })).toBeOnTheScreen();
      });

      it('never overwrites the existing pick’s note or photo on Keep the old ones', async () => {
        await pressPromote();
        await choose('Keep the old ones');
        expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h9', 4);
        expect(mockUpdate.mock.calls[0]![2]).toEqual({ tagIds: ['t1'], personalTags: [] });
        // Only the refused add prepared the photo; the promote step does not prepare it again.
        expect(preparePickPhoto).toHaveBeenCalledTimes(1);
      });

      it('replaces them on Use the new ones', async () => {
        jest.mocked(preparePickPhoto).mockResolvedValue(new ArrayBuffer(8));
        await pressPromote();
        await choose('Use the new ones');
        expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h9', 4);
        expect(mockUpdate).toHaveBeenCalledWith(CLIENT, 'h9', {
          tagIds: ['t1'],
          personalTags: [],
          note: 'New',
          photo: expect.any(ArrayBuffer),
        });
      });

      it('does not ask when the draft has nothing that conflicts', async () => {
        await render(withDraft(<Swap />, { ...READY, tags: [RAMEN] }));
        await settle();
        await replaceDish4();
        await fireEvent.press(screen.getByRole('button', { name: 'Make it a Final Meal instead' }));
        await settle();
        expect(alertSpy).not.toHaveBeenCalled();
        expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h9', 4);
      });
    });

    it('shows the saved-without-photo notice when the photo upload fails', async () => {
      jest.mocked(preparePickPhoto).mockResolvedValue(new ArrayBuffer(8));
      mockUpdate
        .mockRejectedValueOnce(new ApiError('timed out', 'timeout'))
        .mockResolvedValueOnce(makePick({ slot: 4 }));
      function Notice() {
        return <Text testID="notice">{String(usePhotoNotice())}</Text>;
      }
      await render(
        <>
          {withDraft(<Swap />, { ...READY, tags: [RAMEN], photoUri: 'file:///a.jpg' })}
          <Notice />
        </>,
      );
      await settle();
      await replaceDish4();
      await fireEvent.press(screen.getByRole('button', { name: 'Make it a Final Meal instead' }));
      await settle();
      expect(screen.getByTestId('notice')).toHaveTextContent('true');
      expect(mockUpdate).toHaveBeenCalledTimes(2);
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(app)/you');
    });

    it('recognises the pick by the dish name as typed, however it is spelled', async () => {
      await render(withDraft(<Swap />, { ...READY, dishName: 'tonkotsu  ramen!' }));
      await settle();
      await replaceDish4();
      expect(screen.getByRole('button', { name: 'Make it a Final Meal instead' })).toBeOnTheScreen();
    });

    it('shows friendly copy when that promote fails', async () => {
      mockPromote.mockRejectedValue(new ApiError('gone', 'pick_not_found'));
      await render(withDraft(<Swap />, READY));
      await settle();
      await replaceDish4();
      await fireEvent.press(screen.getByRole('button', { name: 'Make it a Final Meal instead' }));
      await settle();
      expect(screen.getByText('That pick isn’t there any more.')).toBeOnTheScreen();
      expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    });

    it('promotes into whichever slot is chosen after the refusal', async () => {
      await render(withDraft(<Swap />, READY));
      await settle();
      await replaceDish4();
      await fireEvent.press(row('Dish 2'));
      await fireEvent.press(screen.getByRole('button', { name: 'Make it a Final Meal instead' }));
      await settle();
      expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h9', 2);
    });
  });

  describe('the Add modal', () => {
    it('stays shut to swipe-down while the draft has content', async () => {
      await render(withDraft(<Swap />, READY));
      await settle();
      expect(mockParentSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
    });
  });

  describe('promoting an honorable pick when the five are full', () => {
    beforeEach(() => {
      mockParams = { promote: 'h1' };
      mockGetPicks.mockResolvedValue([
        ...makeFinals(5),
        makePick({
          id: 'h1',
          tier: 'honorable',
          slot: null,
          dish: { id: 'hd', name: 'Gyoza' },
        }),
      ]);
    });

    it('says the pick is gone when the honorable pick to promote is not on the list', async () => {
      mockParams = { promote: 'missing' };
      await render(withDraft(<Swap />));
      await settle();
      expect(screen.getByText('That pick isn’t there any more.')).toBeOnTheScreen();
    });

    it('shows the honorable pick as the incoming card', async () => {
      await render(withDraft(<Swap />));
      await settle();
      expect(screen.getByText('Gyoza')).toBeOnTheScreen();
      // The incoming card's place line is <restaurant> · <city> too (the five finals share the place).
      expect(screen.getAllByText('Marutama Ramen · Vancouver')).toHaveLength(6);
      expect(screen.queryByText('Bidwell St · Vancouver')).toBeNull();
      expect(screen.getByText('Incoming')).toBeOnTheScreen();
      expect(screen.getAllByRole('radio')).toHaveLength(5);
    });

    it('allows swipe-down while idle (the draft is empty) and not while promoting', async () => {
      let finish: (p: ReturnType<typeof makePick>) => void = () => {};
      mockPromote.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      await render(withDraft(<Swap />));
      await settle();
      expect(mockParentSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
      await fireEvent.press(row('Dish 2'));
      await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 2' }));
      expect(mockParentSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
      expect(mockSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
      await act(async () => finish(makePick()));
    });

    it('promotes with the chosen slot instead of adding', async () => {
      await render(withDraft(<Swap />));
      await settle();
      await fireEvent.press(row('Dish 2'));
      await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 2' }));
      await settle();
      expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h1', 2);
      expect(mockAddPick).not.toHaveBeenCalled();
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(app)/you');
    });

    it('keeps what the Add form held when it hands a duplicate over in promote mode', async () => {
      jest.mocked(preparePickPhoto).mockResolvedValue(new ArrayBuffer(8));
      mockUpdate
        .mockRejectedValueOnce(new ApiError('timed out', 'timeout'))
        .mockResolvedValueOnce(makePick({ slot: 2 }));
      function Notice() {
        return <Text testID="notice">{String(usePhotoNotice())}</Text>;
      }
      await render(
        <>
          {withDraft(<Swap />, {
            tags: [RAMEN],
            personalTags: ['Date night'],
            note: 'The broth.',
            photoUri: 'file:///a.jpg',
          })}
          <Notice />
        </>,
      );
      await settle();
      await fireEvent.press(row('Dish 2'));
      await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 2' }));
      await settle();
      expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h1', 2);
      // The photo upload failed, so the rest is applied without it and the notice shows.
      expect(mockUpdate).toHaveBeenCalledTimes(2);
      expect(mockUpdate.mock.calls[0]![2]).toEqual({
        tagIds: ['t1'],
        personalTags: ['Date night'],
        note: 'The broth.',
        photo: expect.any(ArrayBuffer),
      });
      expect(mockUpdate.mock.calls[1]![2]).toEqual({
        tagIds: ['t1'],
        personalTags: ['Date night'],
        note: 'The broth.',
      });
      expect(screen.getByTestId('notice')).toHaveTextContent('true');
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(app)/you');
    });

    describe('when Add hands over a conflicting photo or note', () => {
      let alertSpy: jest.SpyInstance;
      const withOld = () =>
        makePick({
          id: 'h1',
          tier: 'honorable',
          slot: null,
          dish: { id: 'hd', name: 'Gyoza' },
          note: 'Mine',
          photoUrl: 'https://x/old.jpg',
        });
      const entered = { tags: [], personalTags: [], note: 'New', photoUri: 'file:///a.jpg' };
      beforeEach(() => {
        alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        mockGetPicks.mockResolvedValue([...makeFinals(5), withOld()]);
        jest.mocked(preparePickPhoto).mockResolvedValue(new ArrayBuffer(8));
      });
      afterEach(() => alertSpy.mockRestore());
      const replaceDish2 = async () => {
        await fireEvent.press(row('Dish 2'));
        await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 2' }));
        await settle();
      };

      it('asks once, before promoting', async () => {
        await render(withDraft(<Swap />, entered));
        await settle();
        await replaceDish2();
        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(mockPromote).not.toHaveBeenCalled();
        const buttons = alertSpy.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
        await act(async () => buttons.find((b) => b.text === 'Use the new ones')!.onPress?.());
        await settle();
        expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h1', 2);
        expect(mockUpdate).toHaveBeenCalledWith(
          CLIENT,
          'h1',
          expect.objectContaining({ note: 'New', photo: expect.any(ArrayBuffer) }),
        );
      });

      it('promotes nothing on Cancel', async () => {
        await render(withDraft(<Swap />, entered));
        await settle();
        await replaceDish2();
        const buttons = alertSpy.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
        await act(async () => buttons.find((b) => b.text === 'Cancel')!.onPress?.());
        await settle();
        expect(mockPromote).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockRouter.dismissTo).not.toHaveBeenCalled();
      });

      it('leaves a showing error as it was after Cancel', async () => {
        mockPromote.mockRejectedValueOnce(new ApiError('gone', 'pick_not_found'));
        await render(withDraft(<Swap />, entered));
        await settle();
        await replaceDish2();
        const first = alertSpy.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
        await act(async () => first.find((b) => b.text === 'Keep the old ones')!.onPress?.());
        await settle();
        expect(screen.getByText('That pick isn’t there any more.')).toBeOnTheScreen();
        await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 2' }));
        await settle();
        const second = alertSpy.mock.calls[1]![2] as { text: string; onPress?: () => void }[];
        await act(async () => second.find((b) => b.text === 'Cancel')!.onPress?.());
        await settle();
        expect(screen.getByText('That pick isn’t there any more.')).toBeOnTheScreen();
      });

      it('ignores a second press of Replace while the question is open', async () => {
        await render(withDraft(<Swap />, entered));
        await settle();
        await replaceDish2();
        await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 2' }));
        await settle();
        expect(alertSpy).toHaveBeenCalledTimes(1);
      });

      it('does not ask again when Add already asked (replace param)', async () => {
        mockParams = { promote: 'h1', replace: '1' };
        await render(withDraft(<Swap />, entered));
        await settle();
        await replaceDish2();
        expect(alertSpy).not.toHaveBeenCalled();
        expect(mockUpdate).toHaveBeenCalledWith(
          CLIENT,
          'h1',
          expect.objectContaining({ note: 'New', photo: expect.any(ArrayBuffer) }),
        );
      });

      it('keeps the old ones when Add already answered keep (replace=0)', async () => {
        mockParams = { promote: 'h1', replace: '0' };
        await render(withDraft(<Swap />, entered));
        await settle();
        await replaceDish2();
        expect(alertSpy).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h1', 2);
      });
    });

    it('leaves the pick alone when the draft is empty (the pick-detail entry)', async () => {
      await render(withDraft(<Swap />));
      await settle();
      await fireEvent.press(row('Dish 2'));
      await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 2' }));
      await settle();
      expect(mockPromote).toHaveBeenCalledWith(CLIENT, 'h1', 2);
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('shows friendly copy when promoting fails', async () => {
      mockPromote.mockRejectedValue(new ApiError('gone', 'pick_not_found'));
      await render(withDraft(<Swap />));
      await settle();
      await fireEvent.press(row('Dish 2'));
      await fireEvent.press(screen.getByRole('button', { name: 'Replace Dish 2' }));
      await settle();
      expect(screen.getByText('That pick isn’t there any more.')).toBeOnTheScreen();
    });
  });

  it('says what went wrong when the list cannot load, with a way to retry', async () => {
    mockGetPicks.mockRejectedValueOnce(new TypeError('Network request failed'));
    await render(withDraft(<Swap />, READY));
    await settle();
    expect(screen.getByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await settle();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
  });
});
