'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, followUser, friendlyMessage, saveDish, unsaveDish } from '@finalmeal/api';
import type { FollowState, SharedListPick, SharedListView } from '@finalmeal/api';
import { chipOptions, firstName, groupPicksByPlace } from '@finalmeal/core';
import ListNotFound from '@/app/l/[slug]/not-found';
import { browserClient } from '@/lib/browser-client';
import type { PendingAction, PendingResult } from '@/lib/pending-action';
import { rereadList } from '@/lib/reread';
import type { Reread } from '@/lib/reread';
import { useWebSession } from '@/lib/use-web-session';
import type { MapPin } from '@/map/ListMap';
import { JoinBanner, JoinSection } from './JoinBanner';
import { ListFooter } from './ListFooter';
import { ListHeader } from './ListHeader';
import { LivePill } from './LivePill';
import { MapBar } from './MapBar';
import { PinCard } from './PinCard';
import { ReportDialog } from './ReportDialog';
import { SignupSheet } from './SignupSheet';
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
  /** `?joined=` from /join: what finishing sign-up did, shown once as a notice. */
  joined?: PendingResult | null;
  /** `?report=1` from /join: open the report dialog once the viewer is known. */
  reportOnArrival?: boolean;
  /** `?auth_error=1` from /auth/callback: Apple or Google sign-in did not work; reopen the sheet once with a message. */
  authError?: boolean;
}

const KEEP: Reread = { status: 'keep' };

const NOTICE: Record<PendingResult, (first: string) => string> = {
  saved: () => 'Saved to your list.',
  followed: (first) => `You’re following ${first}.`,
  requested: (first) => `Request sent to ${first}.`,
  none: () => 'You’re in.',
};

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
  list: serverList,
  picks: serverPicks,
  view,
  updated,
  joined = null,
  reportOnArrival = false,
  authError = false,
}: ListBodyProps) {
  const session = useWebSession();
  const signedIn = session.status === 'signed_in';
  const [signedInReread, setReread] = useState<Reread>(KEEP);
  const [rereadDone, setRereadDone] = useState(false);
  const saving = useRef(new Set<string>());
  const [sheet, setSheet] = useState<PendingAction | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [savedOverride, setSavedOverride] = useState<Record<string, boolean>>({});
  const [followed, setFollowed] = useState<FollowState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice] = useState(joined);
  const [reporting, setReporting] = useState(false);
  const [reportPending, setReportPending] = useState(reportOnArrival);
  const [tag, setTag] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const wide = useWide();

  // The server render is anonymous. A signed-in browser reads again with its own session, for
  // what it has saved, who it follows, and (a block either way, or a turned-off link) whether the
  // list is there for it at all.
  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    void rereadList(browserClient(), serverList.slug).then((result) => {
      if (!alive) return;
      setReread(result);
      setRereadDone(true);
    });
    return () => {
      alive = false;
    };
  }, [signedIn, serverList.slug]);

  // `?joined=` is a one-time message: show it, then take it out of the address.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('joined')) return;
    url.searchParams.delete('joined');
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, []);

  // `?auth_error=1` is one-time too: take it out of the address and show the sheet again with the message.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!authError && !url.searchParams.has('auth_error')) return;
    url.searchParams.delete('auth_error');
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
    if (!authError) return;
    // The sheet is a portal into the body, so it can only open once the page is in the browser.
    /* eslint-disable react-hooks/set-state-in-effect */
    setSheetError(friendlyMessage(new ApiError('Sign-in failed', 'sign_in_failed')));
    setSheet({ kind: 'join' });
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [authError]);

  const reread = signedIn ? signedInReread : KEEP;
  const list = reread.status === 'ok' ? reread.list : serverList;
  const picks = reread.status === 'ok' ? reread.picks : serverPicks;
  // A signed-in viewer's owner flag is only known after the re-read; until then show neither Save nor Follow.
  const unsettled = signedIn && !rereadDone;
  // The re-read says so, and so does the session itself (a failed re-read must not show an owner Report).
  const isOwner = signedIn && (list.viewerIsOwner || session.profile?.id === list.owner.id);
  // `?report=1` (back from /join) is one-time too: the dialog opens below once we know who is looking.
  useEffect(() => {
    if (session.status === 'loading') return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('report')) return;
    url.searchParams.delete('report');
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [session.status]);

  // Open from the footer, or on arrival with `report=1` for someone signed in who is not the owner.
  const reportOpen = signedIn && !isOwner && (reporting || (reportPending && !unsettled));
  const closeReport = useCallback(() => {
    setReporting(false);
    setReportPending(false);
  }, []);

  const settling = unsettled || session.status === 'loading';
  const isSaved = useCallback(
    (pick: SharedListPick) => savedOverride[pick.id] ?? pick.saved,
    [savedOverride],
  );

  const onJoin = useCallback(() => setSheet({ kind: 'join' }), []);

  const onSave = useCallback(
    async (pick: SharedListPick) => {
      if (!signedIn) {
        setSheet({ kind: 'save', dishId: pick.dish.id, pickId: pick.id });
        return;
      }
      if (saving.current.has(pick.id)) return;
      saving.current.add(pick.id);
      const wasSaved = savedOverride[pick.id] ?? pick.saved;
      setProblem(null);
      setSavedOverride((m) => ({ ...m, [pick.id]: !wasSaved }));
      try {
        if (wasSaved) await unsaveDish(browserClient(), pick.dish.id);
        else await saveDish(browserClient(), pick.dish.id, pick.id);
      } catch (e) {
        setSavedOverride((m) => ({ ...m, [pick.id]: wasSaved }));
        setProblem(friendlyMessage(e));
      } finally {
        saving.current.delete(pick.id);
      }
    },
    [signedIn, savedOverride],
  );

  const onFollow = useCallback(async () => {
    if (!signedIn) {
      setSheet({ kind: 'follow', userId: list.owner.id });
      return;
    }
    setProblem(null);
    try {
      setFollowed(await followUser(browserClient(), list.owner.id));
    } catch (e) {
      setProblem(friendlyMessage(e));
    }
  }, [signedIn, list.owner.id]);

  const onReport = useCallback(() => {
    if (signedIn) setReporting(true);
    else setSheet({ kind: 'report' });
  }, [signedIn]);

  const onLogout = useCallback(async () => {
    await session.signOut();
    window.location.reload();
  }, [session]);

  // Follow sits after `shared a list`: never on your own list, and not once you already follow.
  const followControl = (): {
    label: 'Follow' | 'Following' | 'Requested';
    onFollow?: () => void;
  } | null => {
    if (isOwner || unsettled) return null;
    const state = signedIn ? (followed ?? list.followState ?? 'none') : 'none';
    if (state === 'active') return followed === 'active' ? { label: 'Following' } : null;
    if (state === 'requested') return { label: 'Requested' };
    return { label: 'Follow', onFollow };
  };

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
          tier: g.picks.some((p) => p.tier === 'final')
            ? ('final' as const)
            : ('honorable' as const),
          label: g.place.name,
          lat: g.place.lat,
          lng: g.place.lng,
        })),
    [groups],
  );
  const selected = groups.find((g) => g.place.id === selectedId) ?? null;
  const mountMap = !empty && (wide || activeView === 'map');

  // Blocked either way, or turned off: the same page an unknown link gets.
  if (reread.status === 'missing') return <ListNotFound onLogout={onLogout} />;

  const follow = followControl();

  return (
    <>
      <div
        className={styles.page}
        inert={(sheet && !signedIn) || reportOpen ? true : undefined}
        data-view={activeView}
        data-card={selected ? 'true' : 'false'}
      >
        <div className={styles.topbar}>
          <WebHeader onJoin={onJoin} onLogout={signedIn ? onLogout : undefined} />
          {notice ? (
            <div className={styles.notice} role="status">
              <span className={styles.noticeTitle}>{NOTICE[notice](first)}</span>
              <span className={styles.noticeBody}>
                Open Final Meal on your phone to choose your five.
              </span>
            </div>
          ) : null}
          {problem ? (
            <div className={styles.notice} role="alert">
              <span className={styles.noticeTitle}>{problem}</span>
            </div>
          ) : null}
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
              <ListHeader list={list} updated={updated} follow={follow} />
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
                      canSave={!isOwner && !unsettled}
                      isSaved={isSaved}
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
            <PinCard
              place={selected.place}
              picks={selected.picks}
              onSave={onSave}
              canSave={!isOwner && !unsettled}
              isSaved={isSaved}
            />
          </div>
        ) : null}
        {empty || signedIn ? null : (
          <div className={styles.barSlot}>
            <MapBar onJoin={onJoin} />
          </div>
        )}
        {signedIn ? null : (
          <>
            <div className={styles.bannerSlot}>
              <JoinBanner first={first} onJoin={onJoin} />
            </div>
            <JoinSection first={first} onJoin={onJoin} />
          </>
        )}
        <div className={styles.footerSlot}>
          <ListFooter
            onReport={isOwner || settling ? undefined : onReport}
            reserveReport={settling && !isOwner}
          />
        </div>
      </div>
      {sheet && !signedIn ? (
        <SignupSheet
          first={first}
          slug={list.slug}
          action={sheet}
          error={sheetError}
          onClose={() => {
            setSheet(null);
            setSheetError(null);
          }}
        />
      ) : null}
      {reportOpen ? <ReportDialog listId={list.id} onClose={closeReport} /> : null}
    </>
  );
}
