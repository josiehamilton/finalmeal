import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { friendlyMessage, getFollowingFeed, getNearbyFeed } from '@finalmeal/api';
import type { FeedCursor, FeedItem } from '@finalmeal/api';
import { appendUniqueByKey } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { cityName } from '../lib/city-name';
import { fontFamily } from '../lib/fonts';
import { useCachedLoad } from '../lib/offline-cache';
import { getSupabase } from '../lib/supabase';
import { useSession } from '../providers/SessionProvider';
import { useFollowedVersion } from '../state/follow-store';
import { FeedCard } from './FeedCard';
import { FeedEmpty } from './FeedEmpty';
import { OfflineBanner } from './OfflineBanner';
import type { FeedEmptyVariant } from './FeedEmpty';
import { PhotoNotice } from './PhotoNotice';
import { PrimaryButton } from './PrimaryButton';

const PAGE = 20;

/** Where the next page starts: Following continues from a cursor, Nearby from an offset. */
type Next = FeedCursor | number | null;

interface Page {
  items: FeedItem[];
  next: Next;
}

async function fetchPage(mode: 'following' | 'nearby', next: Next | undefined): Promise<Page> {
  const client = getSupabase();
  if (mode === 'following') {
    // The cursor goes back exactly as it came: its time has microseconds a Date would lose.
    const page = await getFollowingFeed(
      client,
      (next as FeedCursor | undefined) ?? undefined,
      PAGE,
    );
    return { items: page.items, next: page.next };
  }
  const page = await getNearbyFeed(client, (next as number | undefined) ?? 0, PAGE);
  return { items: page.items, next: page.nextOffset };
}

interface FeedListProps {
  mode: 'following' | 'nearby';
}

/**
 * The Following or Nearby feed: cards, 20 at a time, with pull to refresh, infinite scroll and the
 * right empty message. Nearby means the home city; without one it asks for a city and loads nothing.
 */
export function FeedList({ mode }: FeedListProps) {
  const { profile, refreshProfile } = useSession();
  const homeCityId = profile?.homeCity?.id ?? null;
  const city = profile?.homeCity ? cityName(profile.homeCity.label) : null;
  const followingCount = profile?.counts.following ?? 0;
  const needsCity = mode === 'nearby' && homeCityId === null;
  // Nearby is relative to the home city, so changing it starts the feed over; Following ignores it.
  const cityKey = mode === 'nearby' ? homeCityId : null;

  // Only the Following feed's first page is kept for offline viewing.
  const { run: loadFirstPage, offline } = useCachedLoad<Page>(
    mode === 'following' ? 'feed' : null,
    () => fetchPage(mode, undefined),
  );

  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);

  // Refs mirror what the callbacks need without making them change on every render.
  const itemsRef = useRef<FeedItem[] | null>(null);
  const nextRef = useRef<Next>(null);
  const loadId = useRef(0);
  const moreInFlight = useRef(false);
  // While a next page has failed, scrolling must not ask again: the footer changing re-fires
  // onEndReached, which would loop. Only Try again, or a reload, clears it.
  const moreErrorRef = useRef(false);
  const focusedBefore = useRef(false);
  const refreshProfileRef = useRef(refreshProfile);
  refreshProfileRef.current = refreshProfile;

  /** Loads the first page. Rejection is shown, not thrown; older answers are dropped. */
  const reload = useCallback(
    async (pulled = false) => {
      const id = ++loadId.current;
      moreInFlight.current = false;
      moreErrorRef.current = false;
      // The old cursor belongs to the old list: nothing may page from it while this loads. If the
      // load fails the old list stays on screen, so its cursor comes back.
      const previousNext = nextRef.current;
      nextRef.current = null;
      setLoadingMore(false);
      setMoreError(null);
      setError(null);
      if (pulled) setRefreshing(true);
      try {
        const { value, fromCache } = await loadFirstPage();
        if (id !== loadId.current) return;
        // A saved copy cannot be paged: its cursor is only good while online.
        const page = fromCache ? { ...value, next: null } : value;
        itemsRef.current = page.items;
        nextRef.current = page.next;
        setItems(page.items);
        // An empty Following feed is worded by how many people you follow, so make that current.
        if (mode === 'following' && page.items.length === 0 && !fromCache)
          refreshProfileRef.current().catch(() => {});
      } catch (e) {
        if (id === loadId.current) {
          nextRef.current = previousNext;
          setError(friendlyMessage(e));
        }
      } finally {
        if (id === loadId.current) setRefreshing(false);
      }
    },
    [mode, loadFirstPage],
  );

  const loadMore = useCallback(
    async (retry = false) => {
      if (moreInFlight.current || nextRef.current === null || itemsRef.current === null) return;
      if (moreErrorRef.current && !retry) return;
      moreInFlight.current = true;
      moreErrorRef.current = false;
      const id = loadId.current;
      setLoadingMore(true);
      setMoreError(null);
      try {
        const page = await fetchPage(mode, nextRef.current);
        if (id !== loadId.current) return;
        // Nearby's ranking moves between requests, so a later page can repeat a card.
        const merged = appendUniqueByKey(itemsRef.current ?? [], page.items);
        itemsRef.current = merged;
        nextRef.current = page.next;
        setItems(merged);
      } catch (e) {
        if (id === loadId.current) {
          moreErrorRef.current = true;
          setMoreError(friendlyMessage(e));
        }
      } finally {
        if (id === loadId.current) {
          moreInFlight.current = false;
          setLoadingMore(false);
        }
      }
    },
    [mode],
  );

  // The first load, and again when the home city changes (Nearby is relative to it).
  useEffect(() => {
    if (needsCity) {
      itemsRef.current = [];
      nextRef.current = null;
      setItems([]);
      return;
    }
    void reload();
  }, [reload, needsCity, cityKey]);

  // Coming back to an empty (or failed) feed, say after following someone, looks again.
  useFocusEffect(
    useCallback(() => {
      if (!focusedBefore.current) {
        focusedBefore.current = true;
        return;
      }
      if (needsCity) return;
      if (itemsRef.current === null || itemsRef.current.length === 0) void reload();
    }, [reload, needsCity]),
  );

  // Following someone from the empty table's Popular list fills the feed in (and updates the count
  // that words the empty message) without waiting for a focus change.
  const followedVersion = useFollowedVersion();
  const seenFollowed = useRef(followedVersion);
  useEffect(() => {
    if (seenFollowed.current === followedVersion) return;
    seenFollowed.current = followedVersion;
    if (mode !== 'following' || needsCity) return;
    if (itemsRef.current !== null && itemsRef.current.length > 0) return;
    refreshProfileRef.current().catch(() => {});
    void reload();
  }, [followedVersion, mode, needsCity, reload]);

  const variant: FeedEmptyVariant =
    mode === 'nearby'
      ? needsCity
        ? 'nearby-no-city'
        : 'nearby-empty'
      : followingCount === 0
        ? 'following-nobody'
        : 'following-none';

  // A failed first load, or a failed refresh of an empty feed: say why and offer Try again.
  const failed = error !== null && (items === null || items.length === 0);
  const list = items ?? [];

  return (
    <FlatList<FeedItem>
      testID="feed-list"
      data={list}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) => <FeedCard item={item} />}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      onEndReached={() => void loadMore()}
      onEndReachedThreshold={0.6}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => (needsCity ? Promise.resolve() : reload(true))}
          tintColor={colors.smoke}
          colors={[colors.emberGlow]}
        />
      }
      ItemSeparatorComponent={Gap}
      ListHeaderComponent={
        <>
          {offline ? <OfflineBanner style={styles.notice} /> : null}
          <PhotoNotice style={styles.notice} />
          {error && !failed ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
        </>
      }
      ListEmptyComponent={
        failed ? (
          <View style={styles.problemBox}>
            <Text style={styles.problem} accessibilityRole="alert">
              {error}
            </Text>
            <PrimaryButton label="Try again" onPress={() => void reload()} />
          </View>
        ) : items === null ? (
          <ActivityIndicator
            testID="feed-loading"
            color={colors.emberGlow}
            style={styles.spinner}
          />
        ) : (
          <FeedEmpty variant={variant} cityName={city} />
        )
      }
      ListFooterComponent={
        moreError ? (
          <View style={styles.problemBox}>
            <Text style={styles.problem} accessibilityRole="alert">
              {moreError}
            </Text>
            <PrimaryButton label="Try again" onPress={() => void loadMore(true)} />
          </View>
        ) : loadingMore ? (
          <ActivityIndicator testID="feed-more" color={colors.emberGlow} style={styles.spinner} />
        ) : undefined
      }
    />
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 32 },
  gap: { height: 14 },
  notice: { marginBottom: 14 },
  error: {
    paddingHorizontal: 8,
    paddingBottom: 12,
    fontFamily: fontFamily.uiMedium,
    fontSize: 13,
    color: colors.danger,
  },
  problemBox: { alignItems: 'stretch', gap: 16, paddingHorizontal: 20, paddingTop: 24 },
  problem: {
    fontFamily: fontFamily.uiMedium,
    fontSize: 15,
    color: colors.bone,
    textAlign: 'center',
  },
  spinner: { paddingTop: 32 },
});
