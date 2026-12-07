import styles from './ListFooter.module.css';

interface ListFooterProps {
  /** Opens the report flow. Left out for the list's owner, who sees no Report link. */
  onReport?: () => void;
}

/** `© Final Meal`, the places credit, and `Report this list`. No Terms or Privacy links until those pages exist. */
export function ListFooter({ onReport }: ListFooterProps) {
  return (
    <footer className={styles.footer}>
      <span>© Final Meal</span>
      <span>Places data © Overture Maps Foundation (Apache 2.0, CDLA Permissive 2.0, CC0).</span>
      {onReport ? (
        <button type="button" className={styles.report} onClick={onReport}>
          Report this list
        </button>
      ) : null}
    </footer>
  );
}
