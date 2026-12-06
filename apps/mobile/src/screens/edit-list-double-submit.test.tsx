import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getMyLists, updateSharedList } from '@finalmeal/api';
import type { OwnedList } from '@finalmeal/api';
import EditList from '../../app/(app)/lists/[id]/edit';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: 'l1' }),
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getMyLists: jest.fn(),
  updateSharedList: jest.fn(),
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

const list: OwnedList = {
  id: 'l1',
  slug: 'josies-vancouver',
  title: 'Josie’s Vancouver',
  note: null,
  filter: { scope: 'everything' },
  isActive: true,
  pickCount: 8,
  placeCount: 6,
  finalCount: 1,
  updatedAt: '2026-11-20T00:00:00Z',
  createdAt: '2026-11-20T00:00:00Z',
};

it('sends one update when Save lands twice before the screen shows it is busy', async () => {
  jest.mocked(getMyLists).mockResolvedValue([list]);
  let finish: (l: OwnedList) => void = () => undefined;
  jest.mocked(updateSharedList).mockReturnValue(new Promise<OwnedList>((r) => (finish = r)));
  await render(<EditList />);
  await fireEvent.changeText(await screen.findByLabelText('List name'), 'New name');
  await act(async () => {
    mockPresses['Save']!();
    mockPresses['Save']!();
  });
  expect(updateSharedList).toHaveBeenCalledTimes(1);
  await act(async () => {
    finish(list);
  });
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});
