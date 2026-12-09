import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { friendlyMessage, getSharedList, saveList, updateSharedList } from '@finalmeal/api';
import type { Pick, SharedListPick, SharedListView } from '@finalmeal/api';
import { firstName, groupPicksByPlace, listUrl, slugFromPath } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { Icon } from '../../../src/components/Icon';
import { MoreOptionsButton } from '../../../src/components/MoreOptionsButton';
import { OfflineBanner } from '../../../src/components/OfflineBanner';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { RestaurantGroup } from '../../../src/components/RestaurantGroup';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { SharedListHeader } from '../../../src/components/SharedListHeader';
import { PinMapCard } from '../../../src/components/ProfileMapPanel';
import { ViewToggle } from '../../../src/components/ViewToggle';
import type { ListView } from '../../../src/components/ViewToggle';
import { openDirections } from '../../../src/lib/directions';
import { fontFamily } from '../../../src/lib/fonts';
import { appLinkOrigin } from '../../../src/lib/link-origin';
import { useCachedLoad } from '../../../src/lib/offline-cache';
import { getSupabase } from '../../../src/lib/supabase';
import { pinsForPicks } from '../../../src/map/pins';
import { useFollow } from '../../../src/state/follow';
import {
  announceSavesChanged,
  setSavedState,
  useSave,
  useUnsavedCount,
} from '../../../src/state/save';

const MINI_MAP_HEIGHT = 110;
const MINI_INSETS = { top: 8, bottom: 8 };

type Loaded = { list: SharedListView; picks: SharedListPick[] } | null;

/** The bookmark beside a dish: saves it (or removes it), remembering it came through this pick. */
function DishSave({ pick }: { pick: SharedListPick }) {
  const { saved, busy, error, toggle } = useSave(pick.dish.id, pick.id, pick.saved);
  useEffect(() => {
    if (error) Alert.alert(error);
  }, [error]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${saved ? 'Unsave' : 'Save'} ${pick.dish.name}`}
      accessibilityState={{ busy, selected: saved }}
      onPress={toggle}
      hitSlop={8}
      style={styles.bookmark}
    >
      <Icon
        name="bookmark"
        size={20}
        color={saved ? colors.emberGlow : colors.bone}
        fill={saved ? colors.emberGlow : 'none'}
      />
    </Pressable>
  );
}

/** A non-owner's footer: Follow the owner and Save all. */
function ViewerFooter({ list, picks }: { list: SharedListView; picks: SharedListPick[] }) {
  const { owner } = list;
  const follow = useFollow({
    id: owner.id,
    username: owner.username,
    viewerFollow: list.followState ?? 'none',
    followsViewer: false,
    visibility: owner.isPrivate ? 'private' : 'public',
  });
  // Someone you already follow needs no Follow button; one you just followed keeps it as `Following`.
  const [alreadyFollowing] = useState(list.followState === 'active');
  const unsaved = useUnsavedCount(picks.map((p) => ({ id: p.dish.id, saved: p.saved })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const saveAll = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await saveList(getSupabase(), list.slug);
      for (const pick of picks) setSavedState(pick.dish.id, true);
      announceSavesChanged();
    } catch (e) {
      setError(friendlyMessage(e));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }, [list.slug, picks]);

  const followLabel =
    follow.state === 'active'
      ? 'Following'
      : follow.state === 'requested'
        ? 'Requested'
        : `Follow ${firstName(owner.displayName, owner.username)}`;
  const followError = follow.error;
  const problem = error ?? followError;

  return (
    <View style={styles.footer}>
      {problem ? (
        <Text style={styles.footerProblem} accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      <View style={styles.footerRow}>
        {alreadyFollowing ? null : (
          <View style={styles.followSlot}>
            <PrimaryButton
              label={followLabel}
              variant="ghost"
              announceBusy={follow.busy}
              onPress={follow.toggle}
            />
          </View>
        )}
        {picks.length > 0 ? (
          <View style={styles.saveSlot}>
            <PrimaryButton
              label={unsaved === 0 ? 'All saved' : `Save all ${unsaved}`}
              disabled={unsaved === 0}
              busy={saving}
              icon={<Icon name="bookmark" size={18} color={colors.white} />}
              onPress={saveAll}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** A shared list, as someone opening its link sees it (the SharedList board). */
export default function SharedList() {
  const router = useRouter();
  const params = useLocalSearchParams<{ slug?: string | string[] }>();
  const slug = Array.isArray(params.slug) ? (params.slug[0] ?? '') : (params.slug ?? '');
  const [loaded, setLoaded] = useState<Loaded | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [view, setView] = useState<ListView>('list');
  const [tapped, setTapped] = useState<string | null>(null);
  const [turnOnError, setTurnOnError] = useState<string | null>(null);
  const turningOn = useRef(false);
  const [turnOnBusy, setTurnOnBusy] = useState(false);

  const validSlug = slugFromPath(`/l/${slug}`) !== null;
  // Each list you open is kept (the last five) so it can be read again offline.
  const { run: loadList, offline } = useCachedLoad<Loaded>(validSlug ? `list:${slug}` : null, () =>
    getSharedList(getSupabase(), slug),
  );

  useEffect(() => {
    if (!validSlug) {
      // Never ask the server about something that cannot be a list address.
      setLoaded(null);
      return;
    }
    let cancelled = false;
    setError(null);
    loadList()
      .then(
        ({ value }) => {
          if (!cancelled) setLoaded(value);
        },
        (e) => {
          if (!cancelled) setError(friendlyMessage(e));
        },
      )
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, tries, validSlug, loadList]);

  // Coming back (from Edit list) shows the list as it is now; the first focus is the load above.
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      setTries((n) => n + 1);
    }, []),
  );

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);

  const list = loaded?.list ?? null;
  const picks = useMemo(() => loaded?.picks ?? [], [loaded]);
  const groups = useMemo(() => groupPicksByPlace<SharedListPick>(picks), [picks]);
  const pins = useMemo(() => pinsForPicks(picks), [picks]);
  const selected = tapped && pins.some((p) => p.id === tapped) ? tapped : null;
  const share = useCallback(() => {
    if (!list) return;
    const url = listUrl(appLinkOrigin(), list.slug);
    Share.share({ message: `${list.title} on Final Meal: ${url}` }).catch(() => {});
  }, [list]);

  async function turnOn() {
    if (!list || turningOn.current) return;
    turningOn.current = true;
    setTurnOnError(null);
    setTurnOnBusy(true);
    try {
      await updateSharedList(getSupabase(), list.id, { isActive: true });
      setLoaded((prev) => (prev ? { ...prev, list: { ...prev.list, isActive: true } } : prev));
    } catch (e) {
      setTurnOnError(friendlyMessage(e));
    } finally {
      turningOn.current = false;
      setTurnOnBusy(false);
    }
  }

  const renderGroup = (group: { place: Pick['place']; picks: SharedListPick[] }) => (
    <RestaurantGroup<SharedListPick>
      key={group.place.id}
      place={group.place}
      picks={group.picks}
      mode="save"
      canOpen={(pick) => pick.canOpen}
      onOpenPick={(pick) => router.push(`/pick/${pick.id}`)}
      renderSave={list?.viewerIsOwner ? undefined : (pick) => <DishSave pick={pick} />}
      onDirections={() => {
        openDirections(group.place).catch(() => Alert.alert(friendlyMessage(null)));
      }}
    />
  );

  const here = selected ? groups.find((g) => g.place.id === selected) : undefined;

  let body: React.ReactNode;
  if (loaded === undefined) {
    body = (
      <View style={styles.center}>
        {error ? (
          <>
            <Text style={styles.problem} accessibilityRole="alert">
              {error}
            </Text>
            <PrimaryButton label="Try again" onPress={() => setTries((n) => n + 1)} />
          </>
        ) : (
          <ActivityIndicator testID="shared-list-loading" color={colors.emberGlow} />
        )}
      </View>
    );
  } else if (loaded === null || !list) {
    body = (
      <View style={styles.center}>
        <Text style={styles.unavailable}>This list isn’t available.</Text>
        <Text style={styles.unavailableHint}>The link may have been turned off.</Text>
        <PrimaryButton label="Back" variant="ghost" onPress={goBack} />
      </View>
    );
  } else {
    const header = (
      <SharedListHeader
        list={list}
        now={new Date()}
        onOpenOwner={(id) => router.push(`/u/${id}`)}
      />
    );
    const off =
      list.viewerIsOwner && !list.isActive ? (
        <View style={styles.off}>
          <Text style={styles.offText}>This link is off. Only you can see this list.</Text>
          <View style={styles.offButton}>
            <PrimaryButton
              label="Turn link on"
              variant="ghost"
              size="compact"
              busy={turnOnBusy}
              onPress={turnOn}
            />
          </View>
          {turnOnError ? (
            <Text style={styles.problem} accessibilityRole="alert">
              {turnOnError}
            </Text>
          ) : null}
        </View>
      ) : null;
    const footer = list.viewerIsOwner ? (
      <View style={styles.footer}>
        <View style={styles.footerRow}>
          <View style={styles.followSlot}>
            <PrimaryButton
              label="Edit list"
              variant="ghost"
              onPress={() => router.push(`/lists/${list.id}/edit`)}
            />
          </View>
          {list.isActive ? (
            <View style={styles.saveSlot}>
              <PrimaryButton
                label="Share"
                icon={<Icon name="share" size={18} color={colors.white} />}
                onPress={share}
              />
            </View>
          ) : null}
        </View>
      </View>
    ) : (
      <ViewerFooter list={list} picks={picks} />
    );

    body = (
      <>
        {offline ? <OfflineBanner style={styles.offline} /> : null}
        {view === 'list' ? (
          <ScrollView
            testID="shared-list-scroll"
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  setTries((n) => n + 1);
                }}
                tintColor={colors.smoke}
                colors={[colors.emberGlow]}
              />
            }
          >
            {header}
            {off}
            <ViewToggle value={view} onChange={setView} />
            {pins.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Show the map"
                onPress={() => setView('map')}
                style={styles.mini}
                testID="shared-list-mini-map"
              >
                <View pointerEvents="none" style={styles.fill}>
                  <PinMapCard
                    pins={pins}
                    selectedId={null}
                    height={MINI_MAP_HEIGHT}
                    fitKey={list.slug}
                    interactive={false}
                    insets={MINI_INSETS}
                    flat
                    overlay={null}
                    onPinPress={() => {}}
                    onMapPress={() => {}}
                  />
                </View>
              </Pressable>
            ) : null}
            {groups.length > 0 ? (
              <View>{groups.map(renderGroup)}</View>
            ) : (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No picks here yet.</Text>
                <Text style={styles.emptyHint}>New picks join automatically.</Text>
              </View>
            )}
          </ScrollView>
        ) : (
          <View style={styles.mapScreen}>
            <View style={styles.mapToggle}>
              {off}
              <ViewToggle value={view} onChange={setView} />
            </View>
            {pins.length > 0 ? (
              <PinMapCard
                testID="shared-list-map"
                pins={pins}
                selectedId={selected}
                fitKey={list.slug}
                onPinPress={setTapped}
                onMapPress={() => setTapped(null)}
                overlay={
                  here ? (
                    <View style={styles.pinCard} testID="shared-list-pin-card">
                      <ScrollView>{renderGroup(here)}</ScrollView>
                    </View>
                  ) : null
                }
              />
            ) : (
              <Text style={styles.noMap}>None of these spots are on the map yet.</Text>
            )}
          </View>
        )}
        {footer}
      </>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScreenHeader
        title=""
        onBack={goBack}
        right={
          list ? (
            <View style={styles.headerRight}>
              {!(list.viewerIsOwner && !list.isActive) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Share this list"
                  onPress={share}
                  hitSlop={8}
                >
                  <Icon name="share" size={21} color={colors.bone} />
                </Pressable>
              ) : null}
              {list.viewerIsOwner ? null : (
                <MoreOptionsButton
                  reports={[{ label: 'Report this list', type: 'list', id: list.id }]}
                  owner={{ id: list.owner.id, username: list.owner.username }}
                />
              )}
            </View>
          ) : undefined
        }
      />
      {body}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  offline: { marginHorizontal: 20, marginBottom: 8 },
  screen: { flex: 1, backgroundColor: colors.night },
  center: {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 32,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  problem: { fontFamily: fontFamily.uiMedium, fontSize: 15, color: colors.bone },
  unavailable: {
    fontFamily: fontFamily.serifItalic,
    fontSize: 28,
    lineHeight: 28 * 1.1,
    color: colors.bone,
    textAlign: 'center',
  },
  unavailableHint: {
    fontFamily: fontFamily.ui,
    fontSize: 15,
    color: colors.smoke,
    textAlign: 'center',
  },
  content: { gap: 14, paddingHorizontal: 20, paddingBottom: 24 },
  fill: { flex: 1 },
  mini: { height: MINI_MAP_HEIGHT },
  mapScreen: { flex: 1, gap: 12 },
  mapToggle: { paddingHorizontal: 20, gap: 12 },
  noMap: {
    paddingHorizontal: 20,
    fontFamily: fontFamily.ui,
    fontSize: 15,
    color: colors.smoke,
    textAlign: 'center',
  },
  pinCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    maxHeight: 300,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.ash,
    borderWidth: 1,
    borderColor: colors.line,
  },
  off: { gap: 10 },
  offText: { fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
  offButton: { alignSelf: 'flex-start' },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 32 },
  emptyTitle: { fontFamily: fontFamily.serifItalic, fontSize: 22, color: colors.bone },
  emptyHint: { fontFamily: fontFamily.ui, fontSize: 15, color: colors.smoke },
  bookmark: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 34,
    backgroundColor: colors.night,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  footerRow: { flexDirection: 'row', gap: 10 },
  footerProblem: { fontFamily: fontFamily.uiMedium, fontSize: 14, color: colors.bone },
  followSlot: { flex: 1 },
  saveSlot: { flex: 1.4 },
});
