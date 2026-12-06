import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { friendlyMessage, getMyLists, updateSharedList } from '@finalmeal/api';
import type { OwnedList } from '@finalmeal/api';
import { listUrl } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { KeyboardAvoider } from '../../../../src/components/KeyboardAvoider';
import { LinkRow } from '../../../../src/components/LinkRow';
import { PrimaryButton } from '../../../../src/components/PrimaryButton';
import { ScreenHeader } from '../../../../src/components/ScreenHeader';
import { TextField } from '../../../../src/components/TextField';
import { ToggleRow } from '../../../../src/components/ToggleRow';
import { fontFamily } from '../../../../src/lib/fonts';
import { appLinkOrigin } from '../../../../src/lib/link-origin';
import { getSupabase } from '../../../../src/lib/supabase';

const TITLE_MAX = 80;
const NOTE_MAX = 280;
const COUNTER_FROM = 240;

/** Edit a link: its name, note and on/off state. Its filter and address never change. */
export default function EditList() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [list, setList] = useState<OwnedList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    getMyLists(getSupabase())
      .then((lists) => {
        if (cancelled) return;
        const found = lists.find((l) => l.id === id) ?? null;
        if (!found) {
          setLoadError('This list isn’t available.');
          return;
        }
        setList(found);
        setTitle(found.title);
        setNote(found.note ?? '');
        setActive(found.isActive);
      })
      .catch((e) => {
        if (!cancelled) setLoadError(friendlyMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [id, tries]);

  const trimmedTitle = title.trim();
  const trimmedNote = note.trim();

  async function save() {
    if (!list || busy) return;
    const patch: { title?: string; note?: string | null; isActive?: boolean } = {};
    if (trimmedTitle !== list.title) patch.title = trimmedTitle;
    if (trimmedNote !== (list.note ?? '')) patch.note = trimmedNote === '' ? null : trimmedNote;
    if (active !== list.isActive) patch.isActive = active;
    if (Object.keys(patch).length === 0) {
      router.back();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateSharedList(getSupabase(), list.id, patch);
      router.back();
    } catch (e) {
      setError(friendlyMessage(e));
      setBusy(false);
    }
  }

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScreenHeader title="Edit list" onBack={() => router.back()} backDisabled={busy} />
      <KeyboardAvoider>
        {list === null ? (
          <View style={styles.center}>
            {loadError ? (
              <>
                <Text style={styles.problem} accessibilityRole="alert">
                  {loadError}
                </Text>
                <PrimaryButton label="Try again" onPress={() => setTries((n) => n + 1)} />
              </>
            ) : (
              <ActivityIndicator testID="edit-list-loading" color={colors.emberGlow} />
            )}
          </View>
        ) : (
          <>
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <TextField
                label="List name"
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  setError(null);
                }}
                maxLength={TITLE_MAX}
              />
              <TextField
                label="Note"
                value={note}
                onChangeText={(t) => {
                  setNote(t);
                  setError(null);
                }}
                placeholder="Add a note (optional)"
                multiline
                maxLength={NOTE_MAX}
                counter={note.length >= COUNTER_FROM ? `${note.length} / ${NOTE_MAX}` : undefined}
              />
              <ToggleRow
                label="Link on"
                sub={
                  active
                    ? 'Anyone with the link can see this list.'
                    : 'The link shows “This list isn’t available.”'
                }
                value={active}
                onChange={setActive}
                disabled={busy}
              />
              <LinkRow url={listUrl(appLinkOrigin(), list.slug)} live={active} />
            </ScrollView>
            <View style={styles.footer}>
              <PrimaryButton
                label="Save"
                onPress={save}
                busy={busy}
                disabled={trimmedTitle.length === 0}
              />
              {error ? (
                <Text style={styles.problem} accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}
            </View>
          </>
        )}
      </KeyboardAvoider>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  center: { flex: 1, alignItems: 'stretch', justifyContent: 'center', gap: 20, paddingHorizontal: 32 },
  problem: { fontFamily: fontFamily.uiMedium, fontSize: 13, color: colors.danger },
  content: { gap: 18, paddingHorizontal: 20, paddingBottom: 24 },
  footer: { gap: 12, paddingTop: 12, paddingHorizontal: 20, paddingBottom: 34 },
});
