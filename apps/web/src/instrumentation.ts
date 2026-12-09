import * as Sentry from '@sentry/nextjs';
import { initCrashReports } from './lib/crash-reports';

// Next reads this file from src/ (the app uses src/app). Server and edge reports share one setup.
export async function register() {
  initCrashReports(
    process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,
    process.env.VERCEL_ENV,
  );
}

export const onRequestError = Sentry.captureRequestError;
