import { usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { friendlyMessage, getMyPicks } from '@finalmeal/api';
import type { Pick } from '@finalmeal/api';
import { chipOptions, encodeListFilter, everythingLabel, filterForChip } from '@finalmeal/core';
import type { ChipOption, ListFilter } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { Icon } from '../../../src/components/Icon';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { ShareOptionCard } from '../../../src/components/ShareOptionCard';
import { ShareOptionChip } from '../../../src/components/ShareOptionChip';
import { SkullMark } from '../../../src/components/SkullMark';
import { fontFamily } from '../../../src/lib/fonts';
import { getSupabase } from '../../../src/lib/supabase';
import { useQuickShare } from '../../../src/state/quick-share';

const byCountThenName = (a: ChipOption, b: ChipOption) =>
  b.count - a.count || a.label.localeCompare(b.label);

interface Section {
  title: string;
  /** City chips share in one tap; the others open the Share a list screen. */
  direct?: boolean;
  options: ChipOption[];
  shown: number;
}

/** The Share hub (the ShareHub board): what to share, as a few big options and the person's top cities, food types and tags. */
export default function ShareHub() {
  const router = useRouter();
  const pathname = usePathname();
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const quick = useQuickShare();
  const [sharingKey, setSharingKey] = useState<string | null>(null);
  // Set the moment a share starts, so a second tap in the same frame cannot move the spinner.
  const starting = useRef(false);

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

  const sections = useMemo<Section[]>(() => {
    const options = chipOptions(picks ?? []);
    // A chip whose list cannot be built is not offered.
    const offered = options.filter((o) => filterForChip(o, picks ?? []) !== null);
    const cities = offered.filter((o) => o.kind === 'city');
    const food = offered.filter((o) => o.kind === 'tag' && o.tagKind === 'food_type');
    const tags = offered
      .filter((o) => o.kind === 'tag' && o.tagKind !== 'food_type')
      .sort(byCountThenName);
    return [
      { title: 'Your picks by city', direct: true, options: cities, shown: 6 },
      { title: 'By food type', options: food, shown: 4 },
      { title: 'By tag', options: tags, shown: 3 },
    ].filter((s) => s.options.length > 0);
  }, [picks]);

  const openList = useCallback(
    (filter: ListFilter | null) => {
      if (!filter) return;
      router.push({ pathname: '/share/list', params: { f: encodeListFilter(filter) } });
    },
    [router],
  );

  const shareCity = useCallback(
    (option: ChipOption, key: string, filter: ListFilter | null) => {
      if (!filter || starting.current || quick.busy) return;
      starting.current = true;
      setSharingKey(key);
      void quick.share(filter, { city: option.label }).finally(() => {
        starting.current = false;
      });
    },
    [quick],
  );

  const renderSection = (section: Section, loaded: Pick[]) => {
    const shown = section.options.slice(0, section.shown);
    const more = section.options.length - shown.length;
    return (
      <View key={section.title} style={styles.section}>
        <View style={styles.sectionHead}>
          <Text style={styles.label}>{section.title}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`See all, ${section.title}`}
            onPress={() => router.push('/lists')}
            hitSlop={8}
          >
            <Text style={styles.seeAll}>See all</Text>
          </Pressable>
        </View>
        <View style={styles.chips}>
          {shown.map((option) => {
            const key = `${option.kind}:${option.tagKind ?? ''}:${option.value}`;
            const filter = filterForChip(option, loaded);
            return (
              <ShareOptionChip
                key={key}
                name={option.label}
                count={option.count}
                busy={section.direct && quick.busy && sharingKey === key}
                onPress={() => (section.direct ? shareCity(option, key, filter) : openList(filter))}
              />
            );
          })}
          {more > 0 ? (
            <ShareOptionChip name={`+${more} more`} onPress={() => router.push('/lists')} />
          ) : null}
        </View>
        {section.direct && quick.error ? (
          <Text style={styles.problem} accessibilityRole="alert">
            {quick.error}
          </Text>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScreenHeader title="Share" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text style={styles.title} accessibilityRole="header">
            What are you sharing?
          </Text>
          <Text style={styles.lede}>
            Send a link to the list that fits. Links stay live, so new picks show up for whoever has
            it.
          </Text>
        </View>
        {picks === null ? (
          error ? (
            <View style={styles.center}>
              <Text style={styles.problem} accessibilityRole="alert">
                {error}
              </Text>
              <PrimaryButton label="Try again" onPress={() => setTries((n) => n + 1)} />
            </View>
          ) : (
            <ActivityIndicator testID="share-loading" color={colors.emberGlow} />
          )
        ) : picks.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.empty}>Add a dish first, then share it.</Text>
            <PrimaryButton
              label="Add a dish"
              onPress={() => router.navigate({ pathname: '/add', params: { from: pathname } })}
            />
          </View>
        ) : (
          <>
            {sections.filter((x) => x.direct).map((section) => renderSection(section, picks))}
            <View style={styles.cards}>
              <ShareOptionCard
                mark={<SkullMark size={22} color={colors.emberGlow} />}
                title="Final Meal"
                sub="Your five"
                onPress={() => openList({ scope: 'final_five' })}
              />
              <ShareOptionCard
                mark={<Icon name="list" size={22} color={colors.emberGlow} />}
                title="Everything"
                sub={everythingLabel(picks)}
                onPress={() => openList({ scope: 'everything' })}
              />
            </View>
            {sections.filter((x) => !x.direct).map((section) => renderSection(section, picks))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Build a custom list"
              onPress={() => router.push({ pathname: '/share/list', params: { mode: 'custom' } })}
              style={styles.custom}
            >
              <Icon name="sliders" size={20} color={colors.emberGlow} />
              <View style={styles.customText}>
                <Text style={styles.customTitle}>Build a custom list</Text>
                <Text style={styles.customSub}>
                  Mix a city, food type and tags, e.g. vegan in Tokyo
                </Text>
              </View>
              <Icon name="chev" size={18} color={colors.dim} />
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  content: { gap: 22, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 },
  intro: { gap: 8 },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 34,
    lineHeight: 34 * 1.1,
    color: colors.bone,
  },
  lede: { fontFamily: fontFamily.ui, fontSize: 14, lineHeight: 14 * 1.5, color: colors.smoke },
  center: { alignItems: 'stretch', gap: 20, paddingTop: 8 },
  problem: { fontFamily: fontFamily.uiMedium, fontSize: 15, color: colors.bone },
  empty: { fontFamily: fontFamily.ui, fontSize: 15, color: colors.smoke },
  cards: { flexDirection: 'row', gap: 10 },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  label: {
    fontFamily: fontFamily.uiBold,
    fontSize: 11,
    letterSpacing: 0.12 * 11,
    textTransform: 'uppercase',
    color: colors.dim,
  },
  seeAll: { fontFamily: fontFamily.uiBold, fontSize: 13, color: colors.emberGlow },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  custom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
  },
  customText: { flex: 1, gap: 2 },
  customTitle: { fontFamily: fontFamily.uiBold, fontSize: 15, color: colors.bone },
  customSub: { fontFamily: fontFamily.ui, fontSize: 12, color: colors.smoke },
});
