import { linkOrigin } from '@finalmeal/core';
import { resolveLocalUrl } from './supabase';

/**
 * The origin share links use in the app: `EXPO_PUBLIC_LINK_ORIGIN` when it is set to an http(s) URL,
 * otherwise `https://finalmeal.example`. On the Android emulator a local origin points at 10.0.2.2.
 */
export function appLinkOrigin(): string {
  // Expo only inlines EXPO_PUBLIC_* values written as literal `process.env.EXPO_PUBLIC_X`.
  return resolveLocalUrl(linkOrigin(process.env.EXPO_PUBLIC_LINK_ORIGIN));
}
