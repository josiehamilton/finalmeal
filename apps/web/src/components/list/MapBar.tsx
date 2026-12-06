import styles from './MapBar.module.css';

/** The bar at the foot of a phone's map view. */
export function MapBar({ onJoin }: { onJoin: () => void }) {
  return (
    <div className={styles.bar}>
      <span className={styles.text}>Save these to your own list</span>
      <button type="button" className={styles.join} onClick={onJoin}>
        Join free
      </button>
    </div>
  );
}
