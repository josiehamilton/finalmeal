import { setPendingLink, takePendingLink } from './pending-link';

describe('pending link', () => {
  beforeEach(() => takePendingLink());

  it('keeps a list link and hands it over once', () => {
    setPendingLink('/l/josies-vancouver');
    expect(takePendingLink()).toBe('/l/josies-vancouver');
    expect(takePendingLink()).toBeNull();
  });

  it.each([
    '/u/x',
    'javascript:alert(1)',
    'https://evil.com/l/abc',
    '',
    '/l/ab',
    '/l/abc/extra',
    '//evil.com/l/abc',
  ])('refuses %j', (value) => {
    setPendingLink(value);
    expect(takePendingLink()).toBeNull();
  });

  it('a refused link does not clear a good one', () => {
    setPendingLink('/l/josies-vancouver');
    setPendingLink('/u/x');
    expect(takePendingLink()).toBe('/l/josies-vancouver');
  });
});
