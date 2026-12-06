import { colors } from '@finalmeal/ui-tokens';
import { SkullMark } from '@/components/SkullMark';
import styles from './JoinBanner.module.css';

interface JoinProps {
  /** The owner's first name, for `Save Josie’s picks`. */
  first: string;
  onJoin: () => void;
}

/** The floating invitation at the foot of a phone's list view. */
export function JoinBanner({ first, onJoin }: JoinProps) {
  return (
    <div className={styles.banner}>
      <span className={styles.title}>What would your five be?</span>
      <span className={styles.body}>
        Save {first}’s picks, follow this list and build your own Final Meal. Free.
      </span>
      <button type="button" className={styles.cta} onClick={onJoin}>
        <SkullMark size={16} color={colors.white} />
        Create your Final Meal
      </button>
    </div>
  );
}

/** The full-width invitation under a wide screen's two columns. */
export function JoinSection({ first, onJoin }: JoinProps) {
  return (
    <section className={styles.section}>
      <div className={styles.sectionInner}>
        <div className={styles.sectionText}>
          <h2 className={styles.sectionTitle}>What would your five be?</h2>
          <p className={styles.sectionBody}>
            Save {first}’s picks, follow live lists, and choose your own Final Meal. Free.
          </p>
        </div>
        <button type="button" className={styles.sectionCta} onClick={onJoin}>
          Create your Final Meal
        </button>
      </div>
    </section>
  );
}
