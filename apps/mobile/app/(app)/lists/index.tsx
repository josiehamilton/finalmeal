import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { friendlyMessage, getMyLists, getMyPicks } from '@finalmeal/api';
import type { OwnedList, Pick } from '@finalmeal/api';
import {
  chipOptions,
  cityKey,
  encodeListFilter,
  filterForChip,
  matchesListFilter,
} from '@finalmeal/core';
import type { ChipOption } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { AutoListCard } from '../../../src/components/AutoListCard';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { SharedLinkRow } from '../../../src/components/SharedLinkRow';
import { fontFamily } from '../../../src/lib/fonts';
import { getSupabase } from '../../../src/lib/supabase';
import { cityNameFromKey } from '../../../src/state/share-list';

interface Card {
  key: string;
  option: ChipOption;
  picks: Pick[];
  sub: string;
  filterParam: string;
}

function buildCard(option: ChipOption, all: readonly Pick[]): Card | null {
  const filter = filterForChip(option, all);
  if (!filter) return null;
  const picks = all.filter((p) => matchesListFilter(p, filter));
  let sub: string;
  if (option.kind === 'city') {
    const spots = new Set(picks.map((p) => p.place.id)).size;
    sub = `${spots} ${spots === 1 ? 'spot' : 'spots'}`;
  } else if (option.tagKind === 'personal') {
    sub = 'Your tag';
  } else {
    const cities = [...new Set(picks.map((p) => cityKey(p.place)))];
    sub = cities.length === 1 ? cityNameFromKey(cities[0]!) : `${cities.length} cities`;
  }
  const count = `${picks.length} ${picks.length === 1 ? 'pick' : 'picks'}`;
  return {
    key: `${option.kind}:${option.tagKind ?? ''}:${option.value}`,
    option,
    picks,
    sub: `${count} · ${sub}`,
    filterParam: encodeListFilter(filter),
  };
}

function pairs<T>(items: readonly T[]): [T, ...T[]][] {
  const out: [T, ...T[]][] = [];
  for (let i = 0; i < items.length; i += 2) out.push(items.slice(i, i + 2) as [T, ...T[]]);
  return out;
}

/** Your lists (the MyLists board): your shared links, then the lists your picks and tags make on their own. */
export default function MyLists() {
  const router = useRouter();
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [lists, setLists] = useState<OwnedList[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [linksError, setLinksError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setLinksError(null);
    // Links are a bonus: if they cannot load, the automatic lists still work and the slot says so.
    const links = getMyLists(getSupabase()).catch((e) => {
      if (!cancelled) setLinksError(friendlyMessage(e));
      return [] as OwnedList[];
    });
    Promise.all([getMyPicks(getSupabase()), links])
      .then(([loadedPicks, loadedLists]) => {
        if (cancelled) return;
        setLists(loadedLists);
        setPicks(loadedPicks);
      })
      .catch((e) => {
        if (!cancelled) setError(friendlyMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [tries]);

  const sections = useMemo(() => {
    const all = picks ?? [];
    const cards = chipOptions(all)
      .map((o) => buildCard(o, all))
      .filter((c): c is Card => c !== null);
    return [
      { title: 'Cities', cards: cards.filter((c) => c.option.kind === 'city') },
      {
        title: 'Food types',
        cards: cards.filter((c) => c.option.kind === 'tag' && c.option.tagKind === 'food_type'),
      },
      {
        title: 'Tags',
        cards: cards.filter((c) => c.option.kind === 'tag' && c.option.tagKind !== 'food_type'),
      },
    ].filter((s) => s.cards.length > 0);
  }, [picks]);

  const openView = useCallback(
    (card: Card) =>
      router.push({
        pathname: '/lists/view',
        params: { f: card.filterParam, title: card.option.label },
      }),
    [router],
  );

  const empty = picks !== null && picks.length === 0 && lists.length === 0 && !linksError;

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScreenHeader title="Your lists" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.lede}>
          Built automatically from your picks and tags. Open any list, or share it as a live link.
        </Text>
        {picks === null ? (
          error ? (
            <View style={styles.center}>
              <Text style={styles.problem} accessibilityRole="alert">
                {error}
              </Text>
              <PrimaryButton label="Try again" onPress={() => setTries((n) => n + 1)} />
            </View>
          ) : (
            <ActivityIndicator testID="lists-loading" color={colors.emberGlow} />
          )
        ) : empty ? (
          <Text style={styles.empty}>Your lists fill in as you add dishes.</Text>
        ) : (
          <>
            {lists.length > 0 || linksError ? (
              <View style={styles.section}>
                <Text style={styles.label}>Shared links</Text>
                {linksError ? (
                  <View style={styles.center}>
                    <Text style={styles.problem} accessibilityRole="alert">
                      {linksError}
                    </Text>
                    <PrimaryButton label="Try again" onPress={() => setTries((n) => n + 1)} />
                  </View>
                ) : null}
                <View>
                  {lists.map((list) => (
                    <SharedLinkRow
                      key={list.id}
                      title={list.title}
                      pickCount={list.pickCount}
                      isActive={list.isActive}
                      onPress={() => router.push(`/l/${list.slug}`)}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            {sections.map((section) => (
              <View key={section.title} style={styles.section}>
                <Text style={styles.label}>{section.title}</Text>
                <View style={styles.grid}>
                  {pairs(section.cards).map((pair) => (
                    <View key={pair[0].key} style={styles.row} testID="auto-list-row">
                      {pair.map((card) => (
                        <View key={card.key} style={styles.cell}>
                          <AutoListCard
                            name={card.option.label}
                            photos={card.picks.slice(0, 3).map((p) => p.photoUrl)}
                            sub={card.sub}
                            onOpen={() => openView(card)}
                            onShare={() =>
                              router.push({
                                pathname: '/share/list',
                                params: { f: card.filterParam },
                              })
                            }
                          />
                        </View>
                      ))}
                      {pair.length === 1 ? (
                        <View style={styles.cell} testID="auto-list-spacer" />
                      ) : null}
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  content: { gap: 22, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 },
  lede: { fontFamily: fontFamily.ui, fontSize: 14, lineHeight: 14 * 1.5, color: colors.smoke },
  center: { alignItems: 'stretch', gap: 20 },
  problem: { fontFamily: fontFamily.uiMedium, fontSize: 15, color: colors.bone },
  empty: { fontFamily: fontFamily.ui, fontSize: 15, color: colors.smoke },
  section: { gap: 10 },
  label: {
    fontFamily: fontFamily.uiBold,
    fontSize: 11,
    letterSpacing: 0.12 * 11,
    textTransform: 'uppercase',
    color: colors.dim,
  },
  grid: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1 },
});
