'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { exchangeAuthCode } from '@finalmeal/api';
import { browserClient } from '@/lib/browser-client';
import { afterCallback } from '@/lib/oauth';
import { safeNext } from '@/lib/pending-action';

interface CallbackFlowProps {
  /** The one-time `code` from the provider's return, untrusted and never logged. */
  code: string | null;
  /** The `error` parameter a provider adds when the person backs out or is refused. */
  providerError: string | null;
  /** The `next` parameter, untrusted; only a `/l/<slug>` path is ever followed. */
  next: string | null;
  action: string | null;
}

/**
 * The return from Apple or Google. The PKCE code verifier is in this browser, so the exchange
 * happens here (not on the server), then the browser moves on and this page is gone.
 */
export function CallbackFlow({ code, providerError, next, action }: CallbackFlowProps) {
  const router = useRouter();
  // A code can be traded once; development's double effect must not trade it twice.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Backing out of the provider's page is not a failure: go back to the list quietly.
    if (providerError === 'access_denied') {
      router.replace(safeNext(next));
      return;
    }
    if (!code) {
      router.replace(afterCallback(false, next, action));
      return;
    }
    exchangeAuthCode(browserClient(), code).then(
      () => router.replace(afterCallback(true, next, action)),
      () => router.replace(afterCallback(false, next, action)),
    );
  }, [code, providerError, next, action, router]);

  return (
    <main role="status" aria-live="polite" style={{ padding: 24 }}>
      Signing you in…
    </main>
  );
}
