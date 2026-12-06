import styles from './LivePill.module.css';

/** The `Live` pill: the list is read from the owner's picks on every view. */
export function LivePill() {
  return (
    <span className={styles.pill}>
      <span className={styles.dot} aria-hidden="true" />
      Live
    </span>
  );
}
