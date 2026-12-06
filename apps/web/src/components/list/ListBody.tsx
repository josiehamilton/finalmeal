'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import type { SharedListPick, SharedListView } from '@finalmeal/api';
import { chipOptions, firstName, groupPicksByPlace } from '@finalmeal/core';
import type { MapPin } from '@/map/ListMap';
import { JoinBanner, JoinSection } from './JoinBanner';
import { ListFooter } from './ListFooter';
import { ListHeader } from './ListHeader';
import { LivePill } from './LivePill';
import { MapBar } from './MapBar';
import { PinCard } from './PinCard';
import { TagFilterRow } from './TagFilterRow';
import { ViewToggle } from './ViewToggle';
import { WebHeader } from './WebHeader';
import { WebRestaurantGroup } from './WebRestaurantGroup';
import styles from './ListBody.module.css';

// The map needs a browser (WebGL), so it is never rendered on the server.
const ListMap = dynamic(() => import('@/map/ListMap').then((m) => m.ListMap), { ssr: false });

const MAX_TAGS = 4;
const WIDE_QUERY = '(min-width: 1024px)';
/** The room the phone's top block and bottom bar take over the full-screen map. */
const PHONE_MAP_INSETS = { top: 190, bottom: 210 };

interface ListBodyProps {
  list: SharedListView;
  picks: SharedListPick[];
  view: 'list' | 'map';
  /** `updated 2 days ago`, worked out on the server for this request. */
  updated: string;
  /** Save a dish. Wired to the sign-up sheet in Task 8; does nothing until then. */
  onSave?: (pick: SharedListPick) => void;
  /** Join Final Meal (Open in app, Log in, Create your list/Final Meal, Join free). */
  onJoin?: () => void;
  /** Follow the list's owner. */
  onFollow?: () => void;
}

const nothing = () => {};

function useWide(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(WIDE_QUERY);
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

/** The whole shared-list page: both layouts at once, with CSS choosing which one a screen shows. */
export function ListBody({
  list,
  picks,
  view,
  updated,
  onSave = nothing,
  onJoin = nothing,
}: ListBodyProps) {
  const [tag, setTag] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const wide = useWide();

  const empty = picks.length === 0;
  const activeView = empty ? 'list' : view;
  const first = firstName(list.owner.displayName, list.owner.username);

  const tags = useMemo(
    () =>
      chipOptions(picks)
        .filter((chip) => chip.kind === 'tag' && chip.tagKind !== 'personal')
        .slice(0, MAX_TAGS)
        .map((chip) => ({ key: `${chip.tagKind}:${chip.value}`, name: chip.label })),
    [picks],
  );
  const shown = useMemo(
    () => (tag ? picks.filter((p) => p.tags.some((t) => `${t.kind}:${t.slug}` === tag)) : picks),
    [picks, tag],
  );
  const groups = useMemo(() => groupPicksByPlace(shown), [shown]);
  const pins = useMemo<MapPin[]>(
    () =>
      groups
        .filter((g) => g.place.onMap)
        .map((g) => ({
          id: g.place.id,
          tier: g.picks.some((p) => p.tier === 'final') ? ('final' as const) : ('honorable' as const),
          label: g.place.name,
          lat: g.place.lat,
          lng: g.place.lng,
        })),
    [groups],
  );
  const selected = groups.find((g) => g.place.id === selectedId) ?? null;
  const mountMap = !empty && (wide || activeView === 'map');

  return (
    <div className={styles.page} data-view={activeView} data-card={selected ? 'true' : 'false'}>
      <div className={styles.topbar}>
        <WebHeader onJoin={onJoin} />
        {empty ? null : (
          <div className={styles.mapTop}>
            <div className={styles.mapTitleRow}>
              <h1 className={styles.mapTitle}>{list.title}</h1>
              <LivePill />
            </div>
            <ViewToggle slug={list.slug} current="map" />
          </div>
        )}
      </div>

      <main className={styles.main}>
        <section className={styles.listSection}>
          <div className={styles.head}>
            <ListHeader list={list} updated={updated} />
          </div>
          {empty ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>No picks here yet.</p>
              <p className={styles.emptyBody}>New picks join automatically.</p>
            </div>
          ) : (
            <>
              <div className={styles.toggleWrap}>
                <ViewToggle slug={list.slug} current={activeView} />
              </div>
              <TagFilterRow tags={tags} selected={tag} onSelect={setTag} />
              <ul className={styles.groups}>
                {groups.map((group) => (
                  <WebRestaurantGroup
                    key={group.place.id}
                    place={group.place}
                    picks={group.picks}
                    onSave={onSave}
                  />
                ))}
              </ul>
            </>
          )}
        </section>

        {empty ? null : (
          <section className={styles.mapSection} aria-label="Map of picks">
            {mountMap ? (
              <ListMap
                pins={pins}
                selectedId={selected?.place.id ?? null}
                onSelect={setSelectedId}
                insets={!wide ? PHONE_MAP_INSETS : undefined}
              />
            ) : null}
            <div className={styles.legend} aria-hidden="true">
              <span className={styles.legendItem}>
                <span className={`${styles.dot} ${styles.dotFinal}`} />
                Final Meal
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.dot} ${styles.dotHonorable}`} />
                Honorable
              </span>
            </div>
          </section>
        )}
      </main>

      {selected ? (
        <div className={styles.cardSlot}>
          <PinCard place={selected.place} picks={selected.picks} onSave={onSave} />
        </div>
      ) : null}
      {empty ? null : (
        <div className={styles.barSlot}>
          <MapBar onJoin={onJoin} />
        </div>
      )}
      <div className={styles.bannerSlot}>
        <JoinBanner first={first} onJoin={onJoin} />
      </div>
      <JoinSection first={first} onJoin={onJoin} />
      <div className={styles.footerSlot}>
        <ListFooter />
      </div>
    </div>
  );
}
