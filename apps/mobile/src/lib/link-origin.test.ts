import { Platform } from 'react-native';
import { appLinkOrigin } from './link-origin';

describe('appLinkOrigin', () => {
  const saved = process.env.EXPO_PUBLIC_LINK_ORIGIN;
  afterEach(() => {
    jest.restoreAllMocks();
    if (saved === undefined) delete process.env.EXPO_PUBLIC_LINK_ORIGIN;
    else process.env.EXPO_PUBLIC_LINK_ORIGIN = saved;
  });

  it('is the link domain when the env is unset', () => {
    delete process.env.EXPO_PUBLIC_LINK_ORIGIN;
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(appLinkOrigin()).toBe('https://finalmeal.example');
  });

  it('uses the env origin, without any path', () => {
    process.env.EXPO_PUBLIC_LINK_ORIGIN = 'http://localhost:3000/some/path';
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(appLinkOrigin()).toBe('http://localhost:3000');
  });

  it('falls back to the domain for a value that is not an http(s) URL', () => {
    process.env.EXPO_PUBLIC_LINK_ORIGIN = 'javascript:alert(1)';
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(appLinkOrigin()).toBe('https://finalmeal.example');
  });

  it('reaches the computer at 10.0.2.2 on the Android emulator', () => {
    process.env.EXPO_PUBLIC_LINK_ORIGIN = 'http://localhost:3000';
    jest.replaceProperty(Platform, 'OS', 'android');
    expect(appLinkOrigin()).toBe('http://10.0.2.2:3000');
  });

  it('leaves the real domain alone on Android', () => {
    delete process.env.EXPO_PUBLIC_LINK_ORIGIN;
    jest.replaceProperty(Platform, 'OS', 'android');
    expect(appLinkOrigin()).toBe('https://finalmeal.example');
  });
});
