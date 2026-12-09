'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { exchangeAuthCode } from '@finalmeal/api';
import { browserClient } from '@/lib/browser-client';
import { afterCallback } from '@/lib/oauth';
import { markStarted, parseAction, safeNext } from '@/lib/pending-action';

/**
 * The return from Apple or Google. The PKCE code verifier is in this browser, so the exchange
 * happens here (not on the server), then the browser moves on and this page is gone.
 */
export function CallbackFlow() {
  const router = useRouter();
  // Read in the browser: the server never reads or renders the code, and it is useless without this
  // browser's PKCE verifier. (The GET itself does carry it to the host and CDN logs.)
  const query = useSearchParams();
  const code = query.get('code');
  const providerError = query.get('error');
  const next = query.get('next');
  const action = query.get('do');
  // A code can be traded once; development's double effect must not trade it twice.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Backing out of the provider's page is not a failure: go back to the list quietly.
    if (providerError === 'access_denied' || providerError === 'user_cancelled_authorize') {
      router.replace(safeNext(next));
      return;
    }
    if (!code) {
      router.replace(afterCallback(false, next, action));
      return;
    }
    exchangeAuthCode(browserClient(), code).then(
      () => {
        // The person chose this provider from the list's own sheet, so /join may finish the action at once.
        markStarted(parseAction(action), next);
        router.replace(afterCallback(true, next, action));
      },
      () => router.replace(afterCallback(false, next, action)),
    );
  }, [code, providerError, next, action, router]);

  return (
    <main role="status" aria-live="polite" style={{ padding: 24 }}>
      Signing you in…
    </main>
  );
}
