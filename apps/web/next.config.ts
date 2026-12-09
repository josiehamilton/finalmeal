import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';

const nextConfig: NextConfig = {
  // The e2e run starts a second dev server (broken API URL); it needs its own build dir.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
};

// Source-map upload is wired in only when an auth token is set (Vercel production builds).
export default process.env.SENTRY_AUTH_TOKEN
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      silent: true,
      telemetry: false,
    })
  : nextConfig;
