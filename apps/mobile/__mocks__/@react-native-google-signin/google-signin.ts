import type * as Real from '@react-native-google-signin/google-signin';

// Jest stand-in for the native module: every call is a mock the tests script, typed like the real API.
export const GoogleSignin = {
  configure: jest.fn<
    ReturnType<typeof Real.GoogleSignin.configure>,
    Parameters<typeof Real.GoogleSignin.configure>
  >(),
  hasPlayServices: jest.fn<ReturnType<typeof Real.GoogleSignin.hasPlayServices>, []>(),
  signIn: jest.fn<ReturnType<typeof Real.GoogleSignin.signIn>, []>(),
  signOut: jest.fn<ReturnType<typeof Real.GoogleSignin.signOut>, []>(),
};
