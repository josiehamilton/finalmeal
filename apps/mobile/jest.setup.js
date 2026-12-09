// Native modules that have no implementation under Jest.
jest.mock('react-native-get-random-values', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
// The share sheet and the file API have no implementation under Jest (the new File/Paths API).
// The in-app browser has no implementation under Jest; tests assert on openBrowserAsync.
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })),
}));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: jest.fn().mockImplementation((_dir, name) => ({
    uri: `file:///cache/${name}`,
    create: jest.fn(),
    write: jest.fn(() => Promise.resolve()),
  })),
}));
// Sentry's native module has no implementation under Jest; reports stay off without a DSN anyway.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  setUser: jest.fn(),
  wrap: (component) => component,
}));
