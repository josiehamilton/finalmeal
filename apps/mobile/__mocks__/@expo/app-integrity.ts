// Jest stand-in for the native module: every call is a mock the tests script.
export const isSupported = true;
export const generateKeyAsync = jest.fn();
export const attestKeyAsync = jest.fn();
export const prepareIntegrityTokenProviderAsync = jest.fn();
export const requestIntegrityCheckAsync = jest.fn();
