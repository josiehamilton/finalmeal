import Link from 'next/link';
import { ListFooter } from '@/components/list/ListFooter';
import { WebHeader } from '@/components/list/WebHeader';
import styles from './not-found.module.css';

/** A list that is missing, turned off or hidden from this viewer: all three look the same. */
export default function ListNotFound({ onLogout }: { onLogout?: () => void } = {}) {
  return (
    <div className={styles.shell}>
      <WebHeader onLogout={onLogout} />
      <main className={styles.main}>
        <h1 className={styles.title}>This list isn’t available.</h1>
        <p className={styles.body}>The link may have been turned off, or the list was removed.</p>
        {onLogout ? null : (
          <Link href="/join" className={styles.cta}>
            Get Final Meal
          </Link>
        )}
      </main>
      <ListFooter />
    </div>
  );
}
