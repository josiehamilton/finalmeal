import type { SharedListPick } from '@finalmeal/api';
import { placeWhere } from '@finalmeal/api';
import { BookmarkIcon, ImageIcon } from './icons';
import styles from './PinCard.module.css';

interface PinCardProps {
  place: SharedListPick['place'];
  /** The place's picks on the list, Final Meal first. */
  picks: SharedListPick[];
  onSave: (pick: SharedListPick) => void;
  canSave?: boolean;
  isSaved?: (pick: SharedListPick) => boolean;
}

/** The card above the bottom bar when a pin is selected: the place's first dish, no distance. */
export function PinCard({
  place,
  picks,
  onSave,
  canSave = true,
  isSaved = () => false,
}: PinCardProps) {
  const pick = picks[0];
  if (!pick) return null;
  const where = placeWhere(place);
  const line = [place.name, where].filter(Boolean).join(' · ');
  return (
    <div className={styles.card} data-testid="pin-card">
      {pick.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.photo} src={pick.photoUrl} alt="" />
      ) : (
        <span className={`${styles.photo} ${styles.noPhoto}`} aria-hidden="true">
          <ImageIcon size={15} />
        </span>
      )}
      <span className={styles.text}>
        <span className={styles.dish}>{pick.dish.name}</span>
        <span className={styles.line}>
          {line}
          {picks.length > 1 ? ` · ${picks.length} dishes` : ''}
        </span>
        {pick.tags.length > 0 ? (
          <span className={styles.tags}>
            {pick.tags.map((tag) => (
              <span key={tag.id} className={styles.tag}>
                {tag.name}
              </span>
            ))}
          </span>
        ) : null}
      </span>
      {canSave ? (
        <button
          type="button"
          className={styles.save}
          aria-label={`Save ${pick.dish.name}`}
          aria-pressed={isSaved(pick)}
          onClick={() => onSave(pick)}
        >
          <BookmarkIcon size={18} />
        </button>
      ) : null}
    </div>
  );
}
