import type * as Real from 'expo-apple-authentication';

// Jest stand-in for the native module: every call is a mock the tests script, typed like the real API.
export const AppleAuthenticationScope = { FULL_NAME: 0, EMAIL: 1 } as const;
export const isAvailableAsync = jest.fn<ReturnType<typeof Real.isAvailableAsync>, []>();
export const signInAsync = jest.fn<
  ReturnType<typeof Real.signInAsync>,
  Parameters<typeof Real.signInAsync>
>();
