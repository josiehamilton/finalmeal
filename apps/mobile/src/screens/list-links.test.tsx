import { renderRouter, screen } from 'expo-router/testing-library';
import { getSharedList } from '@finalmeal/api';
import { Text } from 'react-native';
import { makeSharedListPicks, makeSharedListView } from '../test-support/shared-list';
import SharedList from '../../app/(app)/l/[slug]';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getSharedList: jest.fn(),
}));
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({ session: null }),
}));
jest.mock('../lib/supabase', () => ({
  getSupabase: () => ({ fake: 'client' }),
  resolveLocalUrl: (url: string) => url,
}));

const mockGet = jest.mocked(getSharedList);

function routes() {
  return {
    index: () => <Text>Home</Text>,
    '(app)/l/[slug]': SharedList,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ list: makeSharedListView(), picks: makeSharedListPicks() });
});

describe('opening a list link', () => {
  it('opens /l/josies-vancouver on the shared list screen', async () => {
    await renderRouter(routes(), { initialUrl: '/l/josies-vancouver' });
    expect(await screen.findByText('Josie’s Vancouver')).toBeOnTheScreen();
    expect(mockGet).toHaveBeenCalledWith({ fake: 'client' }, 'josies-vancouver');
  });

  it('opens a mixed-case link on the same screen', async () => {
    await renderRouter(routes(), { initialUrl: '/l/Josies-Vancouver' });
    expect(await screen.findByText('Josie’s Vancouver')).toBeOnTheScreen();
    expect(mockGet).toHaveBeenCalledWith({ fake: 'client' }, 'Josies-Vancouver');
  });
});
