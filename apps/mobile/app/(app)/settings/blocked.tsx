import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { friendlyMessage, getBlockedAccounts } from '@finalmeal/api';
import type { BlockedAccount } from '@finalmeal/api';
import { colors, radii } from '@finalmeal/ui-tokens';
import { Avatar } from '../../../src/components/Avatar';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { fontFamily } from '../../../src/lib/fonts';
import { getSupabase } from '../../../src/lib/supabase';
import { useBlock } from '../../../src/state/block';

/** The people you blocked, each with an Unblock button. Row style from the Followers board. */
export default function Blocked() {
  const router = useRouter();
  const { confirmUnblock } = useBlock();
  const [rows, setRows] = useState<BlockedAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    getBlockedAccounts(getSupabase())
      .then((list) => {
        if (!cancelled) setRows(list);
      })
      .catch((e) => {
        if (!cancelled) setError(friendlyMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [tries]);

  const retry = useCallback(() => {
    setRows(null);
    setTries((n) => n + 1);
  }, []);

  function unblocked(id: string) {
    setRows((current) => (current ? current.filter((row) => row.id !== id) : current));
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <ScreenHeader title="Blocked accounts" onBack={() => router.back()} />
      {error ? (
        <View style={styles.center}>
          <Text style={styles.problem} accessibilityRole="alert">
            {error}
          </Text>
          <PrimaryButton label="Try again" onPress={retry} />
        </View>
      ) : rows === null ? (
        <View style={styles.center}>
          <ActivityIndicator testID="blocked-loading" color={colors.emberGlow} />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Avatar
                uri={item.avatarUrl}
                name={item.displayName}
                size={44}
                accessibilityLabel={`${item.displayName}’s photo`}
              />
              <View style={styles.text}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.displayName}
                </Text>
                <Text style={styles.sub} numberOfLines={1}>
                  @{item.username}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Unblock @${item.username}`}
                onPress={() => confirmUnblock(item, () => unblocked(item.id))}
                style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
              >
                <Text style={styles.pillLabel}>Unblock</Text>
              </Pressable>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle} accessibilityRole="header">
                You haven’t blocked anyone.
              </Text>
              <Text style={styles.emptyBody}>
                Blocked people can’t see your profile, picks or lists, and you won’t see theirs.
              </Text>
            </View>
          }
        />
      )}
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
  list: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  text: { flex: 1, gap: 2, minWidth: 0 },
  name: { fontFamily: fontFamily.uiBold, fontSize: 15, color: colors.bone },
  sub: { fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
  pill: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  pillLabel: { fontFamily: fontFamily.uiBold, fontSize: 13, color: colors.bone },
  empty: { gap: 10, paddingTop: 48, alignItems: 'center', paddingHorizontal: 12 },
  emptyTitle: {
    fontFamily: fontFamily.display,
    fontSize: 24,
    lineHeight: 24 * 1.2,
    color: colors.bone,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: fontFamily.ui,
    fontSize: 14,
    lineHeight: 14 * 1.5,
    color: colors.smoke,
    textAlign: 'center',
  },
});
