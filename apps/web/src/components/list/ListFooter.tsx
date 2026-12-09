import Link from 'next/link';
import { CREDITS } from '@finalmeal/core';
import styles from './ListFooter.module.css';

interface ListFooterProps {
  /** Opens the report flow. Left out for the list's owner, who sees no Report link. */
  onReport?: () => void;
  /** While who is looking is not yet known, keep the link's room so the footer does not jump. */
  reserveReport?: boolean;
}

/** `© Final Meal`, the places credit, `Terms`, `Privacy` and `Report this list`. */
export function ListFooter({ onReport, reserveReport = false }: ListFooterProps) {
  return (
    <footer className={styles.footer}>
      <span className={styles.brand}>© Final Meal</span>
      <span>{CREDITS.find((credit) => credit.title === 'Places')?.body}</span>
      <Link href="/terms" className={styles.link}>
        Terms
      </Link>
      <Link href="/privacy" className={styles.link}>
        Privacy
      </Link>
      {onReport ? (
        <button type="button" className={styles.report} onClick={onReport}>
          Report this list
        </button>
      ) : reserveReport ? (
        <span className={styles.reserved} aria-hidden="true">
          Report this list
        </span>
      ) : null}
    </footer>
  );
}
