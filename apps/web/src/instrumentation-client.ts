import * as Sentry from '@sentry/nextjs';
import { initCrashReports } from './lib/crash-reports';

// VERCEL_ENV is not exposed to the browser, so the client reads NEXT_PUBLIC_VERCEL_ENV.
initCrashReports(process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.NEXT_PUBLIC_VERCEL_ENV);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
