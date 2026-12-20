import { usePathname, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { friendlyMessage, getMyPicks } from '@finalmeal/api';
import type { Pick } from '@finalmeal/api';
import {
  chipOptions,
  encodeListFilter,
  filterForChip,
  filterPicks,
  groupPicksByPlace,
  summarizeGroups,
} from '@finalmeal/core';
import type { ChipOption, PickFilter } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { FilterChips, chipKey } from '../../../src/components/FilterChips';
import { FinalMealList } from '../../../src/components/FinalMealList';
import { HonorableList } from '../../../src/components/HonorableList';
import { Icon } from '../../../src/components/Icon';
import { OfflineBanner } from '../../../src/components/OfflineBanner';
import { PhotoNotice } from '../../../src/components/PhotoNotice';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { ProfileHeader } from '../../../src/components/ProfileHeader';
import { ProfileMapPanel } from '../../../src/components/ProfileMapPanel';
import { fontFamily } from '../../../src/lib/fonts';
import { useCachedLoad } from '../../../src/lib/offline-cache';
import { getSupabase } from '../../../src/lib/supabase';
import { useSession } from '../../../src/providers/SessionProvider';
import { usePicksVersion } from '../../../src/state/pick-changes';
import { useQuickShare } from '../../../src/state/quick-share';

type ProfileTab = 'final' | 'honorable' | 'map';

const TABS: { key: ProfileTab; label: string }[] = [
  { key: 'final', label: 'Final Meal' },
  { key: 'honorable', label: 'Honorable' },
  { key: 'map', label: 'Map' },
];

/** The chip as the `filterPicks` filter it stands for. */
function filterFor(chip: ChipOption | null): PickFilter {
  if (!chip) return {};
  if (chip.kind === 'city') return { city: chip.value };
  return chip.tagKind === 'personal' ? { personalTagSlug: chip.value } : { tagSlug: chip.value };
}

export default function You() {
  const router = useRouter();
  const pathname = usePathname();
  const { profile, loading, error: sessionError, profileFromCache, refreshProfile } = useSession();
  const { run: runPicks, offline: picksOffline } = useCachedLoad<Pick[]>('picks', () =>
    getMyPicks(getSupabase()),
  );
  const offline = picksOffline || profileFromCache;
  const [tab, setTab] = useState<ProfileTab>('final');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [picksLoading, setPicksLoading] = useState(true);
  const [chosenChip, setChosenChip] = useState<ChipOption | null>(null);
  // A finger on the map moves the map, not the page: the page's scroll and pull-to-refresh pause.
  const [mapTouched, setMapTouched] = useState(false);
  // Only the newest load may set the picks: an older, slower one must not overwrite it.
  const loadId = useRef(0);

  // A save, swap, move or removal elsewhere changed the picks: refresh the profile's dish count.
  const picksVersion = usePicksVersion();
  const seenVersion = useRef(picksVersion);

  /** Loads the person's picks. Rejects when they cannot be loaded, keeping any picks already shown. */
  async function loadPicks() {
    const id = ++loadId.current;
    const { value: loaded } = await runPicks();
    if (id !== loadId.current) return;
    setPicks(loaded);
  }

  async function refresh() {
    setRefreshing(true);
    setError(null);
    try {
      await Promise.all([refreshProfile(), loadPicks()]);
    } catch (e) {
      setError(friendlyMessage(e));
    } finally {
      setRefreshing(false);
    }
  }

  // The first load, once there is a profile. Later loads come from refresh().
  const profileId = profile?.id;
  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    setPicksLoading(true);
    loadPicks()
      .catch((e) => {
        if (!cancelled) setError(friendlyMessage(e));
      })
      .finally(() => {
        if (!cancelled) setPicksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  useEffect(() => {
    if (picksVersion === seenVersion.current) return;
    seenVersion.current = picksVersion;
    void refresh();
  }, [picksVersion]);

  const finals = useMemo(() => (picks ?? []).filter((p) => p.tier === 'final'), [picks]);
  const options = useMemo(() => chipOptions(picks ?? []), [picks]);
  // A filter whose chip has gone (its last pick was removed) falls back to All.
  const chip = useMemo(
    () => (chosenChip ? (options.find((o) => chipKey(o) === chipKey(chosenChip)) ?? null) : null),
    [options, chosenChip],
  );
  const matching = useMemo(() => filterPicks(picks ?? [], filterFor(chip)), [picks, chip]);
  const matchingIds = useMemo(() => new Set(matching.map((p) => p.id)), [matching]);
  const dimmedIds = useMemo(
    () => (chip ? new Set(finals.filter((p) => !matchingIds.has(p.id)).map((p) => p.id)) : null),
    [chip, finals, matchingIds],
  );
  const matchingFinals = useMemo(
    () => matching.filter((p) => p.tier === 'final').length,
    [matching],
  );
  const matchingHonorables = useMemo(
    () => matching.filter((p) => p.tier === 'honorable'),
    [matching],
  );
  const groups = useMemo(() => groupPicksByPlace(matchingHonorables), [matchingHonorables]);
  const summary = useMemo(
    () => (chip ? `${chip.label} · ${summarizeGroups(groupPicksByPlace(matching))}` : null),
    [chip, matching],
  );

  // The list a selected chip stands for. A chip with no tag on the picks cannot be shared.
  const shareFilter = useMemo(
    () => (chip ? filterForChip(chip, picks ?? []) : null),
    [chip, picks],
  );
  // A second instance, so a city share never spins or errors on the five's icon.
  const cityShare = useQuickShare();
  const quick = useQuickShare();
  // A city chip shares straight to the system sheet; other chips open Share a list.
  const cityName = chip?.kind === 'city' ? chip.label : null;
  const shareLabel = cityName ? `Share your ${cityName} picks` : 'Share these';
  function shareThese() {
    if (!shareFilter) return;
    if (cityName) {
      void cityShare.share(shareFilter, { city: cityName });
      return;
    }
    router.push({ pathname: '/share/list', params: { f: encodeListFilter(shareFilter) } });
  }

  function openPick(pick: Pick) {
    router.push(`/pick/${pick.id}`);
  }
  function addFinal() {
    router.navigate({ pathname: '/add', params: { tier: 'final', from: pathname } });
  }

  if (!profile) {
    // No profile to show: never a blank screen. Say why and offer a retry.
    return (
      <SafeAreaView edges={['top']} style={styles.screen}>
        <View style={styles.center}>
          {refreshing || loading ? (
            <ActivityIndicator testID="you-loading" color={colors.emberGlow} />
          ) : (
            <>
              <Text style={styles.problem} accessibilityRole="alert">
                {error ?? sessionError ?? friendlyMessage(null)}
              </Text>
              <PrimaryButton label="Try again" onPress={refresh} />
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <View style={styles.topBar}>
        <Text style={styles.handle} accessibilityRole="header">{`@${profile.username}`}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share"
          onPress={() => router.push('/share')}
          hitSlop={4}
          style={styles.iconButton}
        >
          <Icon name="share" size={20} color={colors.bone} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings')}
          hitSlop={4}
          style={styles.iconButton}
        >
          <Icon name="sliders" size={21} color={colors.bone} />
        </Pressable>
      </View>
      <ScrollView
        testID="you-scroll"
        scrollEnabled={!mapTouched}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            enabled={!mapTouched}
            onRefresh={refresh}
            tintColor={colors.smoke}
            colors={[colors.emberGlow]}
          />
        }
      >
        <ProfileHeader
          profile={profile}
          dishes={picks?.length}
          onEdit={() => router.push('/settings/edit-profile')}
          onShare={() => router.push('/share')}
          onOpenFollowers={() => router.push(`/u/${profile.id}/follows?tab=followers`)}
          onOpenFollowing={() => router.push(`/u/${profile.id}/follows?tab=following`)}
        />
        {offline ? <OfflineBanner style={styles.notice} /> : null}
        <PhotoNotice style={styles.notice} />
        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <View accessibilityRole="tablist" style={styles.tabs}>
          {TABS.map(({ key, label }) => {
            const on = tab === key;
            const count =
              key === 'final'
                ? matchingFinals
                : key === 'honorable'
                  ? matchingHonorables.length
                  : null;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityLabel={count === null ? label : `${label} ${count}`}
                accessibilityState={{ selected: on }}
                onPress={() => setTab(key)}
                style={[styles.tab, on && styles.tabOn]}
              >
                <Text style={[styles.tabText, on && styles.tabTextOn]}>
                  {label}
                  {count === null ? null : <Text style={styles.tabCount}>{` ${count}`}</Text>}
                </Text>
              </Pressable>
            );
          })}
          {tab === 'final' && finals.length > 0 ? (
            <View style={styles.tabAction}>
              {quick.busy ? (
                <ActivityIndicator testID="quick-share-busy" color={colors.emberGlow} />
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Share your Final Meal"
                  onPress={() => void quick.share({ scope: 'final_five' })}
                  hitSlop={8}
                  style={styles.iconButton}
                >
                  <Icon name="share" size={20} color={colors.emberGlow} />
                </Pressable>
              )}
            </View>
          ) : null}
        </View>
        {tab === 'final' && quick.error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {quick.error}
          </Text>
        ) : null}
        {cityName && cityShare.error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {cityShare.error}
          </Text>
        ) : null}
        {options.length > 0 ? (
          <View style={styles.filters}>
            <FilterChips options={options} selected={chip} onSelect={setChosenChip} />
            {summary && tab !== 'map' ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summary}>{summary}</Text>
                {shareFilter ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={shareLabel}
                    onPress={shareThese}
                    hitSlop={8}
                    style={styles.shareThese}
                  >
                    <Icon name="share" size={15} color={colors.emberGlow} />
                    <Text style={styles.shareTheseText} numberOfLines={1}>
                      {shareLabel}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}
        <View style={styles.panel}>
          {picks === null ? (
            picksLoading || refreshing ? (
              <ActivityIndicator testID="picks-loading" color={colors.emberGlow} />
            ) : (
              <PrimaryButton label="Try again" onPress={refresh} />
            )
          ) : tab === 'map' ? (
            <ProfileMapPanel
              picks={matching}
              chipLabel={chip?.label ?? null}
              emptyText="Your map fills in as you add dishes."
              onOpenPick={(id) => router.push(`/pick/${id}`)}
              onScrollLock={setMapTouched}
              onShareThese={shareFilter ? shareThese : undefined}
              shareLabel={shareLabel}
            />
          ) : tab === 'final' ? (
            <FinalMealList
              picks={finals}
              dimmedIds={dimmedIds}
              onOpen={openPick}
              onAdd={addFinal}
            />
          ) : groups.length > 0 ? (
            <HonorableList groups={groups} onOpen={openPick} />
          ) : (
            <Text style={styles.empty}>
              {chip ? 'No honorable mentions match this filter.' : 'No honorable mentions yet.'}
            </Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 32,
  },
  problem: {
    fontFamily: fontFamily.uiMedium,
    fontSize: 15,
    color: colors.bone,
    textAlign: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 52,
    paddingLeft: 20,
    paddingRight: 12,
  },
  handle: { flex: 1, fontFamily: fontFamily.uiBold, fontSize: 16, color: colors.bone },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: 32 },
  error: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    fontFamily: fontFamily.uiMedium,
    fontSize: 13,
    color: colors.danger,
  },
  notice: { marginHorizontal: 20, marginBottom: 12 },
  tabs: {
    flexDirection: 'row',
    gap: 24,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tab: {
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  tabAction: { marginLeft: 'auto', justifyContent: 'center' },
  tabOn: { borderBottomColor: colors.emberGlow },
  tabText: { fontFamily: fontFamily.uiBold, fontSize: 14, color: colors.dim },
  tabTextOn: { color: colors.bone },
  tabCount: { fontFamily: fontFamily.uiSemiBold, color: colors.dim },
  filters: { gap: 10, paddingTop: 12, paddingBottom: 6 },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 20,
  },
  summary: { flexShrink: 1, fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
  shareThese: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
    maxWidth: '65%',
  },
  shareTheseText: {
    flexShrink: 1,
    fontFamily: fontFamily.uiBold,
    fontSize: 13,
    color: colors.emberGlow,
  },
  panel: { gap: 16, paddingHorizontal: 20, paddingTop: 20 },
  empty: {
    paddingTop: 24,
    fontFamily: fontFamily.ui,
    fontSize: 15,
    color: colors.smoke,
    textAlign: 'center',
  },
});
