import { CheckIcon } from './icons';
import styles from './TagFilterRow.module.css';

export interface FilterTag {
  slug: string;
  name: string;
}

interface TagFilterRowProps {
  tags: readonly FilterTag[];
  /** The chosen tag's slug; null is `All`. */
  selected: string | null;
  onSelect: (slug: string | null) => void;
}

/** `All` and up to four tags of the list's dishes: one at a time, filtering the rows on the page. */
export function TagFilterRow({ tags, selected, onSelect }: TagFilterRowProps) {
  if (tags.length === 0) return null;
  return (
    <div className={styles.row} role="group" aria-label="Filter by tag">
      <Chip label="All" active={selected === null} onClick={() => onSelect(null)} />
      {tags.map((tag) => (
        <Chip
          key={tag.slug}
          label={tag.name}
          active={selected === tag.slug}
          onClick={() => onSelect(selected === tag.slug ? null : tag.slug)}
        />
      ))}
    </div>
  );
}

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={active ? `${styles.chip} ${styles.active}` : styles.chip}
      onClick={onClick}
    >
      {active ? <CheckIcon size={14} /> : null}
      {label}
    </button>
  );
}
