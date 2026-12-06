import styles from './Avatar.module.css';

/** The first letters of the first two words of a name ("Josie Hamilton" becomes "JH"). */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}

interface AvatarProps {
  name: string;
  uri: string | null;
  size: number;
}

/** A round photo, or the person's initials when they have none. */
export function Avatar({ name, uri, size }: AvatarProps) {
  const frame = { width: size, height: size };
  if (uri) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={styles.avatar} src={uri} alt="" style={frame} />;
  }
  return (
    <span
      className={`${styles.avatar} ${styles.initials}`}
      style={{ ...frame, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
}
