import type { SharedListView } from '@finalmeal/api';
import { listCountsLabel } from '@finalmeal/core';
import { Avatar } from './Avatar';
import { LivePill } from './LivePill';
import styles from './ListHeader.module.css';

interface ListHeaderProps {
  list: SharedListView;
  /** `updated 2 days ago`, worked out on the server for this request. */
  updated: string;
  /** The Follow control after `shared a list`; null for the owner and when already following. */
  follow?: { label: 'Follow' | 'Following' | 'Requested'; onFollow?: () => void } | null;
}

/**
 * Who shared the list, its title, the live counts and the note. A phone shows `@username`; a wide
 * screen shows the display name and adds how many Final Meals the list holds.
 */
export function ListHeader({ list, updated, follow = null }: ListHeaderProps) {
  const followControl = follow ? (
    <>
      {' · '}
      {follow.onFollow ? (
        <button type="button" className={styles.follow} onClick={follow.onFollow}>
          {follow.label}
        </button>
      ) : (
        <span className={styles.follow}>{follow.label}</span>
      )}
    </>
  ) : null;
  const counts = listCountsLabel(list.pickCount, list.placeCount);
  const finals =
    list.finalCount > 0
      ? `${list.finalCount} ${list.finalCount === 1 ? 'Final Meal' : 'Final Meals'}`
      : null;
  return (
    <div className={styles.header}>
      <span className={`${styles.by} ${styles.byNarrow}`}>
        <Avatar name={list.owner.displayName} uri={list.owner.avatarUrl} size={26} />
        <span>
          <strong>@{list.owner.username}</strong> shared a list
          {followControl}
        </span>
      </span>
      <span className={`${styles.by} ${styles.byWide}`}>
        <Avatar name={list.owner.displayName} uri={list.owner.avatarUrl} size={32} />
        <span>
          <strong>{list.owner.displayName}</strong> shared a list
          {followControl}
        </span>
      </span>
      <div className={styles.titleBlock}>
        <h1 className={styles.title}>{list.title}</h1>
        <span className={styles.meta}>
          <LivePill />
          <span className={styles.metaNarrow}>{[counts, updated].filter(Boolean).join(' · ')}</span>
          <span className={styles.metaWide}>
            {[counts, finals, updated].filter(Boolean).join(' · ')}
          </span>
        </span>
      </div>
      {list.note ? <p className={styles.note}>“{list.note}”</p> : null}
    </div>
  );
}
