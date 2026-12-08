import type * as Real from '@expo/app-integrity';

// Jest stand-in for the native module: every call is a mock the tests script, typed like the real API.
export const isSupported: boolean = true;
export const generateKeyAsync = jest.fn<ReturnType<typeof Real.generateKeyAsync>, Parameters<typeof Real.generateKeyAsync>>();
export const attestKeyAsync = jest.fn<ReturnType<typeof Real.attestKeyAsync>, Parameters<typeof Real.attestKeyAsync>>();
export const prepareIntegrityTokenProviderAsync = jest.fn<
  ReturnType<typeof Real.prepareIntegrityTokenProviderAsync>,
  Parameters<typeof Real.prepareIntegrityTokenProviderAsync>
>();
export const requestIntegrityCheckAsync = jest.fn<
  ReturnType<typeof Real.requestIntegrityCheckAsync>,
  Parameters<typeof Real.requestIntegrityCheckAsync>
>();
