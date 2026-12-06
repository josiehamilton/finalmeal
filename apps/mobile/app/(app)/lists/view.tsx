import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { friendlyMessage, getMyPicks, sortPicks } from '@finalmeal/api';
import type { Pick } from '@finalmeal/api';
import {
  decodeListFilter,
  encodeListFilter,
  groupPicksByPlace,
  listCountsLabel,
  matchesListFilter,
  tierBreakdown,
} from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { Icon } from '../../../src/components/Icon';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { ProfileMapPanel } from '../../../src/components/ProfileMapPanel';
import { RestaurantGroup } from '../../../src/components/RestaurantGroup';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { TagChip } from '../../../src/components/TagChip';
import { TierToggles } from '../../../src/components/TierToggles';
import { ViewToggle } from '../../../src/components/ViewToggle';
import type { ListView } from '../../../src/components/ViewToggle';
import { fontFamily } from '../../../src/lib/fonts';
import { getSupabase } from '../../../src/lib/supabase';
import {
  draftFromFilter,
  filterFromDraft,
  rankTagChips,
  toCustom,
  toggleTagInDraft,
} from '../../../src/state/share-list';

const VIEW_TAG_CHIPS = 3;

/** Your list (the MyList board): one of your automatic lists, as restaurants or on a map, with a way to share it. */
export default function MyList() {
  const router = useRouter();
  const params = useLocalSearchParams<{ f?: string; title?: string }>();
  const base = useMemo(() => (params.f ? decodeListFilter(params.f) : null), [params.f]);
  const [draft, setDraft] = useState(() => draftFromFilter(base ?? { scope: 'custom' }));
  const [view, setView] = useState<ListView>('list');
  const [mapTouched, setMapTouched] = useState(false);
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    getMyPicks(getSupabase())
      .then((loaded) => {
        if (!cancelled) setPicks(loaded);
      })
      .catch((e) => {
        if (!cancelled) setError(friendlyMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [tries]);

  const filter = useMemo(() => filterFromDraft(draft), [draft]);
  const all = useMemo(() => picks ?? [], [picks]);
  const matching = useMemo(
    () => (filter ? sortPicks(all.filter((p) => matchesListFilter(p, filter))) : []),
    [all, filter],
  );
  const groups = useMemo(() => groupPicksByPlace(matching), [matching]);
  const tagChips = useMemo(() => rankTagChips(all, draft, VIEW_TAG_CHIPS), [all, draft]);
  const chosen = new Set([...draft.foodTypes, ...draft.dietary, ...draft.personal]);
  const finals = matching.filter((p) => p.tier === 'final').length;
  const title = params.title ?? 'Your list';

  const share = useCallback(() => {
    if (!base || !filter) return;
    router.push({ pathname: '/share/list', params: { f: encodeListFilter(filter) } });
  }, [base, filter, router]);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScreenHeader
        title=""
        onBack={() => router.back()}
        right={
          base ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Share this list"
              onPress={share}
              hitSlop={8}
              disabled={!filter}
            >
              <Icon name="share" size={21} color={colors.bone} />
            </Pressable>
          ) : undefined
        }
      />
      {!base ? (
        <View style={styles.center}>
          <Text style={styles.problem}>This list isn’t available.</Text>
        </View>
      ) : picks === null ? (
        <View style={styles.center}>
          {error ? (
            <>
              <Text style={styles.problem} accessibilityRole="alert">
                {error}
              </Text>
              <PrimaryButton label="Try again" onPress={() => setTries((n) => n + 1)} />
            </>
          ) : (
            <ActivityIndicator testID="my-list-loading" color={colors.emberGlow} />
          )}
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={styles.content}
            scrollEnabled={!mapTouched}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.head}>
              <Text style={styles.label}>Your list</Text>
              <Text style={styles.title} accessibilityRole="header">
                {title}
              </Text>
              <Text style={styles.counts}>
                {`${listCountsLabel(matching.length, groups.length)} · ${tierBreakdown(
                  finals,
                  matching.length - finals,
                )}`}
              </Text>
            </View>
            <ViewToggle value={view} onChange={setView} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              <TierToggles
                tiers={draft.tiers}
                onChange={(tiers) => setDraft({ ...toCustom(draft), tiers })}
              />
              {tagChips.map((tag) => (
                <TagChip
                  key={tag.id}
                  label={tag.name}
                  selected={chosen.has(tag.id)}
                  onPress={() => setDraft(toggleTagInDraft(draft, tag))}
                />
              ))}
            </ScrollView>
            {view === 'map' ? (
              <ProfileMapPanel
                picks={matching}
                chipLabel={title}
                emptyText="No picks on the map yet."
                onOpenPick={(id) => router.push(`/pick/${id}`)}
                onScrollLock={setMapTouched}
              />
            ) : groups.length > 0 ? (
              <View>
                {groups.map((group) => (
                  <RestaurantGroup
                    key={group.place.id}
                    place={group.place}
                    picks={group.picks}
                    mode="view"
                    onOpenPick={(pick) => router.push(`/pick/${pick.id}`)}
                  />
                ))}
              </View>
            ) : (
              <Text style={styles.empty}>No picks match yet.</Text>
            )}
          </ScrollView>
          <View style={styles.footer}>
            <PrimaryButton
              label="Share this list"
              icon={<Icon name="share" size={18} color={colors.white} />}
              disabled={!filter}
              onPress={share}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  center: {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 32,
  },
  problem: { fontFamily: fontFamily.uiMedium, fontSize: 15, color: colors.bone },
  content: { gap: 16, paddingHorizontal: 20, paddingBottom: 24 },
  head: { gap: 4 },
  label: {
    fontFamily: fontFamily.uiBold,
    fontSize: 11,
    letterSpacing: 0.12 * 11,
    textTransform: 'uppercase',
    color: colors.dim,
  },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 40,
    lineHeight: 40 * 1.05,
    color: colors.bone,
  },
  counts: { fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
  chips: { flexDirection: 'row', gap: 8, paddingRight: 20 },
  empty: { fontFamily: fontFamily.ui, fontSize: 15, color: colors.smoke },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 34 },
});
