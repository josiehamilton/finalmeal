# Sentry setup (Phase 8 Part B)

Crash reports are off until a DSN is set. The code scrubs events in JavaScript (`packages/core/src/crash-scrub.ts`), but **native crashes (a hard crash in iOS or Android code) skip the JavaScript hooks**, so also switch on Sentry's own scrubbing in each project:

1. Project settings, Security & Privacy: turn on **Prevent Storing of IP Addresses**, **Data Scrubber** and **Use Default Scrubbers**.
2. Add an advanced data-scrubbing rule: remove, type **Email addresses**, source `**`.
3. Make one project for the app and one for the web.

Build-time values (never commit them):

| Value                          | Where                                                                 | Purpose                                                                   |
| ------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `SENTRY_DSN`                   | EAS env (app), Vercel `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN` (web) | turns reports on (not secret)                                             |
| `SENTRY_ORG`, `SENTRY_PROJECT` | EAS env, Vercel                                                       | adds the app plugin; also used by the web upload                          |
| `SENTRY_AUTH_TOKEN`            | EAS secret, Vercel secret                                             | uploads source maps; without it the app plugin has `disableAutoUpload` on |
| `NEXT_PUBLIC_VERCEL_ENV`       | Vercel (set to the value of `VERCEL_ENV`)                             | web client environment name                                               |

`apps/mobile/metro.config.js` uses `getSentryExpoConfig` so release bundles carry debug ids. Check a real crash and a source-map upload on a development build (pending an idle Mac).
