'use client';

import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { colors } from '@finalmeal/ui-tokens';
import { SkullMark } from '@/components/SkullMark';
import { encodeAction } from '@/lib/pending-action';
import type { PendingAction } from '@/lib/pending-action';
import { CloseIcon, MailIcon } from './icons';
import { useDialog } from './useDialog';
import styles from './SignupSheet.module.css';

interface SignupSheetProps {
  /** The owner's first name. */
  first: string;
  slug: string;
  action: PendingAction;
  onClose: () => void;
}

/** The sign-up prompt over a shared list: a dialog that traps focus and closes on Escape, the backdrop or Close. */
export function SignupSheet({ first, slug, action, onClose }: SignupSheetProps) {
  const sheet = useRef<HTMLDivElement>(null);
  const headingId = 'signup-sheet-title';
  const heading =
    action.kind === 'follow'
      ? `Follow ${first} on Final Meal.`
      : action.kind === 'report'
        ? 'Log in to report this list.'
        : `Save ${first}’s picks to your own list.`;
  const join = `/join?next=/l/${slug}&do=${encodeAction(action)}`;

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
