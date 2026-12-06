import type { SharedListPick } from '@finalmeal/api';
import { colors } from '@finalmeal/ui-tokens';
import { SkullMark } from '@/components/SkullMark';
import { directionsUrl } from '@/lib/directions';
import { BookmarkIcon, DirectionsIcon, ImageIcon, PinIcon } from './icons';
import styles from './WebRestaurantGroup.module.css';

interface WebRestaurantGroupProps {
  place: SharedListPick['place'];
  picks: SharedListPick[];
  onSave: (pick: SharedListPick) => void;
  /** Whether a pick shows a bookmark at all (not on your own list). */
  canSave?: boolean;
  isSaved?: (pick: SharedListPick) => boolean;
}

/** A restaurant and the dishes on the list there. Rows never open a pick: there is no web pick page. */
export function WebRestaurantGroup({
  place,
  picks,
  onSave,
  canSave = true,
  isSaved = () => false,
}: WebRestaurantGroupProps) {
  return (
    <li className={styles.group}>
      <div className={styles.head}>
        <span className={styles.pin}>
          <PinIcon size={18} />
        </span>
        <span className={styles.name}>
          <span className={styles.placeName}>{place.name}</span>
          <span className={styles.where}>
            {place.label}
            {picks.length > 1 ? (
              <>
                {' · '}
                <strong>{picks.length} dishes</strong>
              </>
            ) : null}
          </span>
        </span>
        <a
          className={styles.round}
          href={directionsUrl(place)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Directions to ${place.name}`}
        >
          <DirectionsIcon size={15} />
        </a>
      </div>
      <ul className={styles.dishes}>
        {picks.map((pick) => (
          <li key={pick.id} className={styles.dish}>
            {pick.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={styles.photo} src={pick.photoUrl} alt="" loading="lazy" />
            ) : (
              <span className={`${styles.photo} ${styles.noPhoto}`} aria-hidden="true">
                <ImageIcon size={15} />
              </span>
            )}
            <span className={styles.text}>
              <span className={styles.dishName}>{pick.dish.name}</span>
              {pick.tier === 'final' && pick.slot !== null ? (
                <span className={`${styles.mark} ${styles.final}`}>
                  <SkullMark size={11} color={colors.emberGlow} />
                  Final Meal #{pick.slot}
                </span>
              ) : (
                <span className={styles.mark}>Honorable</span>
              )}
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
                className={styles.round}
                aria-label={`Save ${pick.dish.name}`}
                aria-pressed={isSaved(pick)}
                onClick={() => onSave(pick)}
              >
                <BookmarkIcon size={15} />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </li>
  );
}
