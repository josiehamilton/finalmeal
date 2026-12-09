import { describe, expect, it } from 'vitest';
import { scrubBreadcrumb, scrubEvent } from './crash-scrub';

describe('scrubEvent', () => {
  it('replaces emails in the message, exception values and breadcrumbs', () => {
    const out = scrubEvent({
      message: 'failed for ann@example.com today',
      exception: { values: [{ value: 'bad row for bob.s@mail.co.uk' }, { type: 'Error' }] },
      breadcrumbs: [
        {
          category: 'http',
          message: 'to cy@x.io',
          data: { to: 'cy@x.io', status: 400, n: { a: 1 } },
        },
      ],
    });
    expect(out.message).toBe('failed for [email] today');
    expect(out.exception?.values?.[0]?.value).toBe('bad row for [email]');
    expect(out.breadcrumbs?.[0]?.message).toBe('to [email]');
    expect(out.breadcrumbs?.[0]?.data).toEqual({ to: '[email]', status: 400, n: { a: 1 } });
  });

  it('keeps only the user id', () => {
    const out = scrubEvent({
      user: { id: 'u1', email: 'a@b.co', ip_address: '1.2.3.4', username: 'ann' },
    });
    expect(out.user).toEqual({ id: 'u1' });
  });

  it('drops a user with no id', () => {
    expect(scrubEvent({ user: { email: 'a@b.co' } }).user).toBeUndefined();
  });

  it('drops request data, cookies and headers', () => {
    const out = scrubEvent({
      request: {
        url: 'https://finalmeal.app/l/abc',
        method: 'POST',
        data: { email: 'a@b.co' },
        cookies: { s: '1' },
        headers: { Authorization: 'x' },
      },
    });
    expect(out.request).toEqual({ url: 'https://finalmeal.app/l/abc', method: 'POST' });
  });

  it('removes the one-time code from the url and query string', () => {
    const out = scrubEvent({
      request: {
        url: 'https://finalmeal.app/auth/callback?code=SECRET&next=%2Fme',
        query_string: 'code=SECRET&next=%2Fme',
      },
    });
    expect(JSON.stringify(out)).not.toContain('SECRET');
    expect(out.request?.url).toBe('https://finalmeal.app/auth/callback');
    expect(out.request?.query_string).toBeUndefined();
  });

  it('handles an object query string and a url that cannot be parsed', () => {
    const out = scrubEvent({
      request: { url: 'not a url?code=SECRET', query_string: { code: 'SECRET' } },
    });
    expect(JSON.stringify(out)).not.toContain('SECRET');
  });

  it('drops console breadcrumbs', () => {
    const out = scrubEvent({
      breadcrumbs: [
        { category: 'console', message: 'hi' },
        { category: 'navigation', message: 'go' },
      ],
    });
    expect(out.breadcrumbs).toEqual([{ category: 'navigation', message: 'go' }]);
  });

  it('keeps an event with nothing to scrub as it is', () => {
    const e = { message: 'plain', level: 'error' };
    expect(scrubEvent(e)).toEqual(e);
  });
});

describe('scrubBreadcrumb', () => {
  it('drops console breadcrumbs and scrubs the rest', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'x' })).toBeNull();
    expect(scrubBreadcrumb({ category: 'ui', message: 'a@b.co' })).toEqual({
      category: 'ui',
      message: '[email]',
    });
  });
});

describe('scrubBreadcrumb data', () => {
  it('scrubs nested strings and arrays, and keeps numbers', () => {
    const out = scrubBreadcrumb({
      data: { n: { a: 1, who: 'a@b.co' }, list: ['x@y.io', 2, { e: 'p@q.com' }] },
    });
    expect(out?.data).toEqual({
      n: { a: 1, who: '[email]' },
      list: ['[email]', 2, { e: '[email]' }],
    });
  });

  it('strips query and fragment from url, from and to', () => {
    const out = scrubBreadcrumb({
      category: 'navigation',
      data: {
        url: 'https://finalmeal.app/auth/callback?code=SECRET',
        from: '/a?code=SECRET#x',
        to: '/b#frag',
        nested: { url: '/c?code=SECRET' },
      },
    });
    expect(JSON.stringify(out)).not.toContain('SECRET');
    expect(out?.data).toMatchObject({
      from: '/a',
      to: '/b',
      url: 'https://finalmeal.app/auth/callback',
    });
  });

  it('caps depth', () => {
    let deep: Record<string, unknown> = { s: 'a@b.co' };
    for (let i = 0; i < 20; i++) deep = { d: deep };
    expect(JSON.stringify(scrubBreadcrumb({ data: deep }))).not.toContain('a@b.co');
  });
});
