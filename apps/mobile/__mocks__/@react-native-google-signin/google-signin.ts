// Jest stand-in for the native module: every call is a mock the tests script.
export const GoogleSignin = {
  configure: jest.fn(),
  hasPlayServices: jest.fn(),
  signIn: jest.fn(),
};
