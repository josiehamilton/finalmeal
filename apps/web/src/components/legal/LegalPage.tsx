import type { ReactNode } from 'react';
import Link from 'next/link';
import { LEGAL_UPDATED, SUPPORT_EMAIL } from '@finalmeal/core';
import { WORDMARK_TEXT } from '@finalmeal/ui-tokens';
import { ListFooter } from '@/components/list/ListFooter';
import styles from './LegalPage.module.css';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** `2026-12-08` becomes `8 December 2026`. */
export function longDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}

/** The email link every legal page ends with. */
export function ContactLink() {
  return <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;
}

/** A server-rendered text page: wordmark, title, last-updated line, body and the shared footer. */
export function LegalPage({
  title,
  updated = LEGAL_UPDATED,
  children,
}: {
  title: string;
  /** A page whose text changed after the shared date shows its own (`2026-12-12`). */
  updated?: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell}>
      <div className={styles.top}>
        <Link href="/" className={styles.wordmark}>
          {WORDMARK_TEXT}
        </Link>
      </div>
      <main className={styles.main}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.updated}>{`Last updated ${longDate(updated)}`}</p>
        <div className={styles.body}>{children}</div>
      </main>
      <ListFooter />
    </div>
  );
}
