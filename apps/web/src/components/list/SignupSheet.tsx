'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { colors } from '@finalmeal/ui-tokens';
import { SkullMark } from '@/components/SkullMark';
import { encodeAction } from '@/lib/pending-action';
import type { PendingAction } from '@/lib/pending-action';
import { CloseIcon, MailIcon } from './icons';
import styles from './SignupSheet.module.css';

interface SignupSheetProps {
  /** The owner's first name. */
  first: string;
  slug: string;
  action: PendingAction;
  onClose: () => void;
}

const FOCUSABLE = 'a[href], button:not([disabled])';

/** The sign-up prompt over a shared list: a dialog that traps focus and closes on Escape, the backdrop or Close. */
export function SignupSheet({ first, slug, action, onClose }: SignupSheetProps) {
  const sheet = useRef<HTMLDivElement>(null);
  const headingId = 'signup-sheet-title';
  const heading =
    action.kind === 'follow'
      ? `Follow ${first} on Final Meal.`
      : `Save ${first}’s picks to your own list.`;
  const join = `/join?next=/l/${slug}&do=${encodeAction(action)}`;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    sheet.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    // The page behind does not scroll while the sheet is open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !sheet.current) return;
    const items = [...sheet.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const firstItem = items[0];
    const lastItem = items[items.length - 1];
    if (!firstItem || !lastItem) return;
    const active = document.activeElement;
    if (!sheet.current.contains(active)) {
      event.preventDefault();
      firstItem.focus();
    } else if (event.shiftKey && active === firstItem) {
      event.preventDefault();
      lastItem.focus();
    } else if (!event.shiftKey && active === lastItem) {
      event.preventDefault();
      firstItem.focus();
    }
  }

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
        <a className={styles.email} href={join}>
          <MailIcon size={18} />
          Continue with email
        </a>
        <p className={styles.login}>
          Have an account? <a href={join}>Log in</a>
        </p>
      </div>
    </div>,
    document.body,
  );
}
