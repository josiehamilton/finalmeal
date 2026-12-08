/** The app's identity on each platform, in one place (Decision 1). It must have no imports: `app.config.ts` loads this file directly. */
export const APP_IDS = {
  iosBundleId: 'app.finalmeal',
  androidPackage: 'app.finalmeal',
  scheme: 'finalmeal',
} as const;
