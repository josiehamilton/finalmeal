import { render } from '@testing-library/react-native';
import { takePendingLink } from '../lib/pending-link';
import { SignedOutRedirect } from './SignedOutRedirect';

let mockPathname = '/l/josies-vancouver';
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  usePathname: () => mockPathname,
  Redirect: (props: { href: string }) => {
    mockRedirect(props.href);
    return null;
  },
}));

describe('SignedOutRedirect', () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    takePendingLink();
  });

  it('keeps a list link and goes to Welcome', async () => {
    mockPathname = '/l/josies-vancouver';
    await render(<SignedOutRedirect />);
    expect(mockRedirect).toHaveBeenCalledWith('/welcome');
    expect(takePendingLink()).toBe('/l/josies-vancouver');
  });

  it('keeps nothing for any other screen', async () => {
    mockPathname = '/settings';
    await render(<SignedOutRedirect />);
    expect(mockRedirect).toHaveBeenCalledWith('/welcome');
    expect(takePendingLink()).toBeNull();
  });
});
