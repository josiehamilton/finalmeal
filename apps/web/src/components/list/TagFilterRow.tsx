import { CheckIcon } from './icons';
import styles from './TagFilterRow.module.css';

export interface FilterTag {
  /** `${kind}:${slug}`: slugs are only unique within a kind. */
  key: string;
  name: string;
}

interface TagFilterRowProps {
  tags: readonly FilterTag[];
  /** The chosen tag's key; null is `All`. */
  selected: string | null;
  onSelect: (key: string | null) => void;
}

/** `All` and up to four tags of the list's dishes: one at a time, filtering the rows on the page. */
export function TagFilterRow({ tags, selected, onSelect }: TagFilterRowProps) {
  if (tags.length === 0) return null;
  return (
    <div className={styles.row} role="group" aria-label="Filter by tag">
      <Chip label="All" active={selected === null} onClick={() => onSelect(null)} />
      {tags.map((tag) => (
        <Chip
          key={tag.key}
          label={tag.name}
          active={selected === tag.key}
          onClick={() => onSelect(selected === tag.key ? null : tag.key)}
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
