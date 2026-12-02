import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { friendlyMessage, getMyLists, getMyPicks, sortPicks } from '@finalmeal/api';
import type { OwnedList, Pick, Tag } from '@finalmeal/api';
import {
  chipOptions,
  decodeListFilter,
  defaultListTitle,
  firstName,
  groupPicksByPlace,
  joinsAutomatically,
  listCountsLabel,
  listFiltersEqual,
  listUrl,
  matchesListFilter,
  slugifyListTitle,
} from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { Icon } from '../../../src/components/Icon';
import { KeyboardAvoider } from '../../../src/components/KeyboardAvoider';
import { LinkRow } from '../../../src/components/LinkRow';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { RestaurantGroup } from '../../../src/components/RestaurantGroup';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { TagChip } from '../../../src/components/TagChip';
import { TierToggles } from '../../../src/components/TierToggles';
import { fontFamily } from '../../../src/lib/fonts';
import { appLinkOrigin } from '../../../src/lib/link-origin';
import { getSupabase } from '../../../src/lib/supabase';
import { useSession } from '../../../src/providers/SessionProvider';
import {
  cityLabelFromKey,
  cityNameFromKey,
  draftFromFilter,
  filterFromDraft,
  findTag,
  toCustom,
  toggleCityInDraft,
  toggleTagInDraft,
  useShareList,
} from '../../../src/state/share-list';
import type { ShareDraft } from '../../../src/state/share-list';

const PREVIEW_GROUPS = 3;
const MAX_TAG_CHIPS = 6;
const MAX_NAMED_REMAINING = 5;
const COPIED_MS = 2000;

const KIND_ORDER = { dietary: 0, food_type: 1, personal: 2 } as const;

function startingDraft(f: string | undefined, mode: string | undefined): ShareDraft {
  const decoded = f ? decodeListFilter(f) : null;
  if (decoded) return draftFromFilter(decoded);
  if (mode === 'custom') return draftFromFilter({ scope: 'custom' });
  return draftFromFilter({ scope: 'everything' });
}

const tagIds = (d: ShareDraft) => [...d.foodTypes, ...d.dietary, ...d.personal];

/** Share a list (the ShareList board): name it, see what it holds, then copy or send its live link. */
export default function ShareList() {
  const router = useRouter();
  const params = useLocalSearchParams<{ f?: string; mode?: string }>();
  const { profile } = useSession();
  const { share, busy, error: shareError, clearError } = useShareList();

  const [draft, setDraft] = useState<ShareDraft>(() => startingDraft(params.f, params.mode));
  const customMode = useRef(!params.f && params.mode === 'custom').current;
  const [typed, setTyped] = useState<string | null>(null);
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lists, setLists] = useState<OwnedList[]>([]);
  const [tries, setTries] = useState(0);
  const [shared, setShared] = useState<OwnedList | null>(null);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    getMyPicks(getSupabase())
      .then((loaded) => {
        if (!cancelled) setPicks(loaded);
      })
      .catch((e) => {
        if (!cancelled) setLoadError(friendlyMessage(e));
      });
    // The person's existing lists only pre-fill the name and link; without them the screen still works.
    getMyLists(getSupabase())
      .then((loaded) => {
        if (!cancelled) setLists(loaded);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [tries]);

  const filter = useMemo(() => filterFromDraft(draft), [draft]);
  const allPicks = useMemo(() => picks ?? [], [picks]);
  const matching = useMemo(
    () => (filter ? sortPicks(allPicks.filter((p) => matchesListFilter(p, filter))) : []),
    [allPicks, filter],
  );
  const groups = useMemo(() => groupPicksByPlace(matching), [matching]);

  // Names for the default title and the sentence under the preview.
  const labels = useMemo(() => {
    const byId = new Map<string, Tag>();
    for (const pick of allPicks) for (const t of pick.tags) byId.set(t.id, t);
    const tags = tagIds(draft)
      .map((id) => byId.get(id)?.name)
      .filter((n): n is string => Boolean(n));
    const cityKey = draft.cities.length === 1 ? draft.cities[0] : undefined;
    return { city: cityKey ? cityNameFromKey(cityKey) : undefined, tags };
  }, [allPicks, draft]);

  const existing = useMemo(() => {
    if (!filter) return null;
    if (shared && listFiltersEqual(shared.filter, filter)) return shared;
    return lists.find((l) => l.isActive && listFiltersEqual(l.filter, filter)) ?? null;
  }, [filter, lists, shared]);

  const first = profile ? firstName(profile.displayName, profile.username) : '';
  const defaultTitle = filter ? defaultListTitle(first, filter, labels) : '';
  const title = typed ?? existing?.title ?? defaultTitle;

  const origin = appLinkOrigin();
  // A private person's new link ends in a random part only the server knows.
  const previewSlug = slugifyListTitle(title) + (profile?.visibility === 'private' ? '-…' : '');
  const url = existing ? listUrl(origin, existing.slug) : listUrl(origin, previewSlug);

  const counts = listCountsLabel(matching.length, groups.length);
  const oneCity = draft.scope === 'custom' && draft.cities.length === 1 ? draft.cities[0] : null;

  // The tag chips offer the tags of the picks that fit the city and tiers, so any-of choices can be widened.
  const options = useMemo(() => chipOptions(allPicks), [allPicks]);
  const tagChips = useMemo(() => {
    if (!filter) return [];
    const base = filterFromDraft({ ...draft, foodTypes: [], dietary: [], personal: [] });
    if (!base) return [];
    const counts = new Map<string, { tag: Tag; count: number }>();
    for (const pick of allPicks) {
      if (!matchesListFilter(pick, base)) continue;
      for (const tag of pick.tags) {
        const entry = counts.get(tag.id);
        if (entry) entry.count += 1;
        else counts.set(tag.id, { tag, count: 1 });
      }
    }
    const ranked = [...counts.values()].sort(
      (a, b) =>
        KIND_ORDER[a.tag.kind] - KIND_ORDER[b.tag.kind] ||
        b.count - a.count ||
        a.tag.name.localeCompare(b.tag.name),
    );
    const chosen = new Set(tagIds(draft));
    const top = ranked.slice(0, MAX_TAG_CHIPS);
    const missing = ranked.filter((r) => chosen.has(r.tag.id) && !top.includes(r));
    return [...top, ...missing].map((r) => r.tag);
  }, [allPicks, draft, filter]);

  const change = useCallback(
    (next: ShareDraft) => {
      setDraft(next);
      setShared(null);
      setActionError(null);
      clearError();
    },
    [clearError],
  );

  const chosen = new Set(tagIds(draft));
  const canShare = Boolean(filter) && title.trim().length > 0 && !busy;

  async function makeList(): Promise<OwnedList | null> {
    if (!filter) return null;
    setActionError(null);
    const list = await share(title, filter);
    if (list) setShared(list);
    return list;
  }

  async function copyLink() {
    const list = await makeList();
    if (!list) return;
    try {
      await Clipboard.setStringAsync(listUrl(origin, list.slug));
    } catch (e) {
      setActionError(friendlyMessage(e));
      return;
    }
    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  async function sendLink() {
    const list = await makeList();
    if (!list) return;
    const link = listUrl(origin, list.slug);
    try {
      await Share.share({ message: `${list.title} on Final Meal: ${link}`, url: link });
    } catch (e) {
      setActionError(friendlyMessage(e));
    }
  }

  // The sentence under the preview.
  const remaining = groups.slice(PREVIEW_GROUPS).map((g) => g.place.name);
  const joins = filter
    ? joinsAutomatically(filter, { city: labels.city, tag: labels.tags.length === 1 ? labels.tags[0] : undefined })
    : '';
  const more =
    remaining.length === 0
      ? joins
      : remaining.length > MAX_NAMED_REMAINING
        ? `+ ${remaining.slice(0, 4).join(', ')} and ${remaining.length - 4} more. ${joins}`
        : `+ ${remaining.join(', ')}. ${joins}`;

  const problem = shareError ?? actionError;

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScreenHeader title="Share a list" onBack={() => router.back()} />
      <KeyboardAvoider>
        {picks === null ? (
          <View style={styles.center}>
            {loadError ? (
              <>
                <Text style={styles.problem} accessibilityRole="alert">
                  {loadError}
                </Text>
                <PrimaryButton label="Try again" onPress={() => setTries((n) => n + 1)} />
              </>
            ) : (
              <ActivityIndicator testID="share-list-loading" color={colors.emberGlow} />
            )}
          </View>
        ) : (
          <>
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.nameBlock}>
                <Text style={styles.label}>List name</Text>
                <TextInput
                  accessibilityLabel="List name"
                  value={title}
                  onChangeText={(text) => {
                    setTyped(text);
                    setActionError(null);
                    clearError();
                  }}
                  maxLength={80}
                  placeholderTextColor={colors.dim}
                  selectionColor={colors.emberGlow}
                  style={styles.nameInput}
                />
                <View style={styles.meta}>
                  {oneCity ? <Icon name="pin" size={14} color={colors.smoke} /> : null}
                  <Text style={styles.metaText}>
                    {oneCity ? `${cityLabelFromKey(oneCity)} · ${counts}` : counts}
                  </Text>
                </View>
              </View>

              {customMode ? (
                <View style={styles.groups}>
                  <ChipGroup title="Cities">
                    {options
                      .filter((o) => o.kind === 'city')
                      .map((o) => (
                        <TagChip
                          key={o.value}
                          label={o.label}
                          selected={draft.cities.includes(o.value)}
                          onPress={() => change(toggleCityInDraft(draft, o.value))}
                        />
                      ))}
                  </ChipGroup>
                  {(
                    [
                      ['Food types', 'food_type'],
                      ['Dietary', 'dietary'],
                      ['Your tags', 'personal'],
                    ] as const
                  ).map(([heading, kind]) => (
                    <ChipGroup key={kind} title={heading}>
                      {options
                        .filter((o) => o.kind === 'tag' && o.tagKind === kind)
                        .map((o) => {
                          const tag = findTag(allPicks, kind, o.value);
                          if (!tag) return null;
                          return (
                            <TagChip
                              key={tag.id}
                              label={o.label}
                              selected={chosen.has(tag.id)}
                              onPress={() => change(toggleTagInDraft(draft, tag))}
                            />
                          );
                        })}
                    </ChipGroup>
                  ))}
                </View>
              ) : null}

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
                testID="share-chips"
              >
                {draft.scope !== 'final_five' ? (
                  <TierToggles
                    tiers={draft.tiers}
                    onChange={(tiers) => change({ ...toCustom(draft), tiers })}
                  />
                ) : null}
                {customMode
                  ? null
                  : tagChips.map((tag) => (
                      <TagChip
                        key={tag.id}
                        label={tag.name}
                        selected={chosen.has(tag.id)}
                        onPress={() => change(toggleTagInDraft(draft, tag))}
                      />
                    ))}
              </ScrollView>

              <View style={styles.preview}>
                {groups.slice(0, PREVIEW_GROUPS).map((group) => (
                  <RestaurantGroup
                    key={group.place.id}
                    place={group.place}
                    picks={group.picks}
                    mode="check"
                  />
                ))}
                {matching.length === 0 ? (
                  <Text style={styles.more}>No picks match yet. New ones join automatically.</Text>
                ) : more ? (
                  <Text style={styles.more}>{more}</Text>
                ) : null}
              </View>
            </ScrollView>

            <View style={styles.footer}>
              <LinkRow url={url} />
              <View style={styles.buttons}>
                <View style={styles.button}>
                  <PrimaryButton
                    label={copied ? 'Copied' : 'Copy link'}
                    variant="ghost"
                    icon={<Icon name={copied ? 'check' : 'link'} size={18} color={colors.bone} />}
                    disabled={!canShare}
                    busy={busy}
                    onPress={copyLink}
                  />
                </View>
                <View style={styles.button}>
                  <PrimaryButton
                    label="Send"
                    icon={<Icon name="share" size={18} color={colors.white} />}
                    disabled={!canShare}
                    onPress={sendLink}
                  />
                </View>
              </View>
              {problem ? (
                <Text style={styles.problem} accessibilityRole="alert">
                  {problem}
                </Text>
              ) : null}
            </View>
          </>
        )}
      </KeyboardAvoider>
    </SafeAreaView>
  );
}

function ChipGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingHorizontal: 32 },
  problem: { fontFamily: fontFamily.uiMedium, fontSize: 13, color: colors.danger },
  content: { gap: 16, paddingHorizontal: 20, paddingBottom: 24 },
  nameBlock: { gap: 6 },
  label: {
    fontFamily: fontFamily.uiBold,
    fontSize: 11,
    letterSpacing: 0.12 * 11,
    textTransform: 'uppercase',
    color: colors.dim,
  },
  nameInput: {
    paddingTop: 4,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineStrong,
    fontFamily: fontFamily.display,
    fontSize: 30,
    color: colors.bone,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
  groups: { gap: 14 },
  group: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chips: { flexDirection: 'row', gap: 8, paddingRight: 20 },
  preview: { gap: 0 },
  more: {
    paddingTop: 8,
    fontFamily: fontFamily.ui,
    fontSize: 13,
    color: colors.dim,
  },
  footer: { gap: 12, paddingTop: 14, paddingHorizontal: 20, paddingBottom: 34 },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { flex: 1 },
});
