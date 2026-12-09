import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CallbackFlow } from './CallbackFlow';

export const metadata: Metadata = {
  title: 'Signing in',
  robots: { index: false },
};

// Static on purpose: the query (with its one-time code) is read in the browser only.
export default function CallbackPage() {
  return (
    <Suspense>
      <CallbackFlow />
    </Suspense>
  );
}
