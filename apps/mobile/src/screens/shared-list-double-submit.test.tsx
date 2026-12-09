import { act, render, screen } from '@testing-library/react-native';
import { followUser, getSharedList, saveList, updateSharedList } from '@finalmeal/api';
import SharedList from '../../app/(app)/l/[slug]';
import { clearFollowStates } from '../state/follow-store';
import { clearSaveStates } from '../state/save';
import { makeSharedListPicks, makeSharedListView } from '../test-support/shared-list';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ slug: 'josies-vancouver' }),
  useFocusEffect: () => {},
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getSharedList: jest.fn(),
  saveList: jest.fn(),
  followUser: jest.fn(),
  updateSharedList: jest.fn(),
}));
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({ session: null }),
}));
jest.mock('../lib/supabase', () => ({
  getSupabase: () => ({ fake: 'client' }),
  resolveLocalUrl: (url: string) => url,
}));
// A pass-through button that hands the test the latest onPress, so two presses can land before React commits `busy`.
const mockPresses: Record<string, () => void> = {};
jest.mock('../components/PrimaryButton', () => ({
  PrimaryButton: ({ label, onPress }: { label: string; onPress: () => void }) => {
    mockPresses[label] = onPress;
    return null;
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  clearFollowStates();
  clearSaveStates();
  jest.mocked(getSharedList).mockResolvedValue({
    list: makeSharedListView(),
    picks: makeSharedListPicks(),
  });
});

it('calls saveList once when Save all lands twice before the screen shows it is busy', async () => {
  let finish: (n: number) => void = () => undefined;
  jest.mocked(saveList).mockReturnValue(new Promise<number>((r) => (finish = r)));
  await render(<SharedList />);
  await screen.findByTestId('shared-list-mini-map');
  await act(async () => {
    mockPresses['Save all 7']!();
    mockPresses['Save all 7']!();
  });
  expect(saveList).toHaveBeenCalledTimes(1);
  await act(async () => finish(7));
});

it('follows once when Follow lands twice before the screen shows it is busy', async () => {
  let finish: (s: 'active') => void = () => undefined;
  jest.mocked(followUser).mockReturnValue(new Promise((r) => (finish = r)));
  await render(<SharedList />);
  await screen.findByTestId('shared-list-mini-map');
  await act(async () => {
    mockPresses['Follow Josie']!();
    mockPresses['Follow Josie']!();
  });
  expect(followUser).toHaveBeenCalledTimes(1);
  await act(async () => finish('active'));
});

it('turns the link on once when Turn link on lands twice', async () => {
  jest.mocked(getSharedList).mockResolvedValue({
    list: makeSharedListView({ viewerIsOwner: true, followState: null, isActive: false }),
    picks: makeSharedListPicks(),
  });
  let finish: (v: never) => void = () => undefined;
  jest.mocked(updateSharedList).mockReturnValue(new Promise((r) => (finish = r)));
  await render(<SharedList />);
  await screen.findByTestId('shared-list-mini-map');
  await act(async () => {
    mockPresses['Turn link on']!();
    mockPresses['Turn link on']!();
  });
  expect(updateSharedList).toHaveBeenCalledTimes(1);
  await act(async () => finish({} as never));
});
