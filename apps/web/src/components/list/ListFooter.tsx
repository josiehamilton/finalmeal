import styles from './ListFooter.module.css';

/** `© Final Meal` and the places credit. No Terms, Privacy or Report links until those pages exist. */
export function ListFooter() {
  return (
    <footer className={styles.footer}>
      <span>© Final Meal</span>
      <span>Places from Foursquare Open Source Places (Apache 2.0).</span>
    </footer>
  );
}
