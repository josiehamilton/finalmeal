'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { friendlyMessage, signInWithProvider } from '@finalmeal/api';
import { colors } from '@finalmeal/ui-tokens';
import { SkullMark } from '@/components/SkullMark';
import { browserClient } from '@/lib/browser-client';
import { authProviders, oauthRedirectTo } from '@/lib/oauth';
import type { AuthProvider } from '@/lib/oauth';
import { encodeAction, markStarted } from '@/lib/pending-action';
import type { PendingAction } from '@/lib/pending-action';
import { CloseIcon, MailIcon } from './icons';
import { useDialog } from './useDialog';
import styles from './SignupSheet.module.css';

interface SignupSheetProps {
  /** The owner's first name. */
  first: string;
  slug: string;
  action: PendingAction;
  /** A message to show above the buttons, such as a sign-in that did not work. */
  error?: string | null;
  onClose: () => void;
}

const PROVIDERS = authProviders(process.env.NEXT_PUBLIC_AUTH_PROVIDERS);
const LABEL: Record<AuthProvider, string> = {
  apple: 'Continue with Apple',
  google: 'Continue with Google',
};

/** The sign-up prompt over a shared list: a dialog that traps focus and closes on Escape, the backdrop or Close. */
export function SignupSheet({ first, slug, action, error = null, onClose }: SignupSheetProps) {
  const [problem, setProblem] = useState<string | null>(error);
  const [starting, setStarting] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const headingId = 'signup-sheet-title';
  const heading =
    action.kind === 'follow'
      ? `Follow ${first} on Final Meal.`
      : action.kind === 'report'
        ? 'Log in to report this list.'
        : `Save ${first}’s picks to your own list.`;
  const join = `/join?next=/l/${slug}&do=${encodeAction(action)}`;
  // Tapping through to /join is the person starting this action: /join may finish it without asking again.
  const startJoin = () => markStarted(action, `/l/${slug}`);

  // Back from the provider can restore this page from the back/forward cache with the button still busy.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setStarting(false);
    };
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  async function continueWith(provider: AuthProvider) {
    if (starting) return;
    setStarting(true);
    setProblem(null);
    try {
      // The browser leaves for the provider and comes back to /auth/callback.
      await signInWithProvider(
        browserClient(),
        provider,
        oauthRedirectTo(window.location.origin, slug, action),
      );
    } catch (e) {
      setProblem(friendlyMessage(e));
      setStarting(false);
    }
  }

  const onKeyDown = useDialog(sheet, onClose);

  // In the body, beside the page, so the page can be made inert while the sheet is up.
  return createPortal(
    <div className={styles.layer} onKeyDown={onKeyDown}>
      <div
        className={styles.backdrop}
        data-testid="signup-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={sheet}
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
      >
        <span className={styles.handle} aria-hidden="true" />
        <div className={styles.top}>
          <SkullMark size={40} color={colors.ember} />
          <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
            <CloseIcon size={21} />
          </button>
        </div>
        <h2 id={headingId} className={styles.heading}>
          {heading}
        </h2>
        <p className={styles.body}>
          A free Final Meal account lets you save picks, follow live lists like this one, and choose
          your own five.
        </p>
        {problem ? (
          <p className={styles.error} role="alert">
            {problem}
          </p>
        ) : null}
        <div className={styles.buttons}>
          {PROVIDERS.map((provider) => (
            <button
              key={provider}
              type="button"
              className={provider === 'apple' ? styles.apple : styles.google}
              disabled={starting}
              onClick={() => void continueWith(provider)}
            >
              {LABEL[provider]}
            </button>
          ))}
          <a className={styles.email} href={join} onClick={startJoin}>
            <MailIcon size={18} />
            Continue with email
          </a>
        </div>
        <p className={styles.login}>
          Have an account?{' '}
          <a href={join} onClick={startJoin}>
            Log in
          </a>
        </p>
      </div>
    </div>,
    document.body,
  );
}
