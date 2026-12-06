import { WORDMARK_TEXT, colors } from '@finalmeal/ui-tokens';
import { SkullMark } from '@/components/SkullMark';
import styles from './WebHeader.module.css';

interface WebHeaderProps {
  /**
   * The sign-up action behind `Open in app`, `Log in` and `Create your list`. Without it the header
   * is the wordmark alone (the not-found and can't-reach pages have nothing to join).
   */
  onJoin?: () => void;
  /** Set for a signed-in viewer: the right side is `Log out` instead of the sign-up buttons. */
  onLogout?: () => void;
}

/** The page header: skull and wordmark, with `Open in app` on a phone and `Log in` / `Create your list` on a wide screen. */
export function WebHeader({ onJoin, onLogout }: WebHeaderProps) {
  return (
    <header className={styles.header}>
      <span className={styles.brand}>
        <span className={styles.skull}>
          <SkullMark size={18} color={colors.ember} />
        </span>
        <span className={styles.wordmark}>{WORDMARK_TEXT}</span>
      </span>
      {onLogout ? (
        <button type="button" className={styles.logout} onClick={onLogout}>
          Log out
        </button>
      ) : onJoin ? (
        <>
          <button type="button" className={styles.openInApp} onClick={onJoin}>
            Open in app
          </button>
          <button type="button" className={styles.login} onClick={onJoin}>
            Log in
          </button>
          <button type="button" className={styles.create} onClick={onJoin}>
            Create your list
          </button>
        </>
      ) : null}
    </header>
  );
}
