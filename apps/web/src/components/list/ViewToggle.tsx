import Link from 'next/link';
import { ListIcon, MapIcon } from './icons';
import styles from './ViewToggle.module.css';

interface ViewToggleProps {
  slug: string;
  current: 'list' | 'map';
}

/** `List` / `Map`: two links, so the view is part of the address (`?view=map`). */
export function ViewToggle({ slug, current }: ViewToggleProps) {
  const base = `/l/${slug}`;
  return (
    <nav className={styles.toggle} aria-label="View">
      <Link
        href={base}
        className={styles.option}
        aria-current={current === 'list' ? 'page' : undefined}
      >
        <ListIcon />
        List
      </Link>
      <Link
        href={`${base}?view=map`}
        className={styles.option}
        aria-current={current === 'map' ? 'page' : undefined}
      >
        <MapIcon />
        Map
      </Link>
    </nav>
  );
}
