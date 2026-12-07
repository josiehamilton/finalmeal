import styles from './ListFooter.module.css';

interface ListFooterProps {
  /** Opens the report flow. Left out for the list's owner, who sees no Report link. */
  onReport?: () => void;
  /** While who is looking is not yet known, keep the link's room so the footer does not jump. */
  reserveReport?: boolean;
}

/** `© Final Meal`, the places credit, and `Report this list`. No Terms or Privacy links until those pages exist. */
export function ListFooter({ onReport, reserveReport = false }: ListFooterProps) {
  return (
    <footer className={styles.footer}>
      <span>© Final Meal</span>
      <span>Places data © Overture Maps Foundation (Apache 2.0, CDLA Permissive 2.0, CC0).</span>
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
