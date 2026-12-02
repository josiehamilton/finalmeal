import { describe, expect, it } from 'vitest';
import { LINK_DOMAIN, displayLink, linkOrigin, listUrl, slugFromPath } from './links';

describe('links', () => {
  it('has one domain value', () => expect(LINK_DOMAIN).toBe('finalmeal.example'));
  it('uses the default origin without an override', () => {
    expect(linkOrigin()).toBe('https://finalmeal.example');
    expect(linkOrigin(null)).toBe('https://finalmeal.example');
    expect(linkOrigin('')).toBe('https://finalmeal.example');
  });
  it('uses an http(s) override without a trailing slash', () => {
    expect(linkOrigin('http://localhost:3000/')).toBe('http://localhost:3000');
    expect(linkOrigin('https://example.org')).toBe('https://example.org');
  });
  it('ignores other schemes and junk', () => {
    expect(linkOrigin('javascript:alert(1)')).toBe('https://finalmeal.example');
    expect(linkOrigin('not a url')).toBe('https://finalmeal.example');
  });
  it('keeps only the origin of an override', () => {
    expect(linkOrigin('https://u:p@evil.com/x?y#')).toBe('https://evil.com');
  });
  it('builds and displays list urls', () => {
    const url = listUrl('https://finalmeal.example', 'josies-vancouver');
    expect(url).toBe('https://finalmeal.example/l/josies-vancouver');
    expect(displayLink(url)).toBe('finalmeal.example/l/josies-vancouver');
    expect(displayLink('http://localhost:3000/l/abc')).toBe('localhost:3000/l/abc');
  });
  it('reads a slug from a path', () => {
    expect(slugFromPath('/l/Josies-Vancouver')).toBe('Josies-Vancouver');
    expect(slugFromPath('/l/../x')).toBeNull();
    expect(slugFromPath('/l/ab')).toBeNull();
    expect(slugFromPath('/l/abc/extra')).toBeNull();
    expect(slugFromPath('/x/abc')).toBeNull();
    expect(slugFromPath('/l/abc%00')).toBeNull();
    expect(slugFromPath(`/l/${'a'.repeat(500)}`)).toBeNull();
  });
});
