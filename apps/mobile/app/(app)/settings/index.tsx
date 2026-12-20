import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { friendlyMessage, signOut } from '@finalmeal/api';
import { legalUrl } from '@finalmeal/core';
import { colors, typeScale } from '@finalmeal/ui-tokens';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { SettingsRow } from '../../../src/components/SettingsRow';
import { fontFamily } from '../../../src/lib/fonts';
import { appLinkOrigin } from '../../../src/lib/link-origin';
import { forgetAttestation } from '../../../src/lib/attestation';
import { unregisterPushOnSignOut } from '../../../src/lib/push';
import { getSupabase } from '../../../src/lib/supabase';
import { clearCached } from '../../../src/lib/offline-cache';
import { clearCityOffers } from '../../../src/state/city-share-offer';
import { useSession } from '../../../src/providers/SessionProvider';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{title}</Text>
      <View>{children}</View>
    </View>
  );
}

export default function Settings() {
  const router = useRouter();
  const { profile, session } = useSession();
  const userId = session?.user?.id;
  const provider = session?.user?.app_metadata?.provider;
  const signInMethod = provider === 'apple' ? 'Apple' : provider === 'google' ? 'Google' : 'Email';
  const [error, setError] = useState<string | null>(null);
  const version = Constants.expoConfig?.version;

  async function logOut() {
    setError(null);
    try {
      // The sign-in gate sends a signed-out person to Welcome; nothing to navigate here.
      // Forget this device's push token first: it needs the session that sign-out ends.
      await unregisterPushOnSignOut(getSupabase());
      await signOut(getSupabase());
      // Nor does this person's device-check state.
      if (userId) await forgetAttestation(userId);
      // Nothing saved for offline viewing outlives the sign-in it belongs to.
      await clearCached();
      // Nor which cities were offered for sharing.
      if (userId) await clearCityOffers(userId);
    } catch (e) {
      setError(friendlyMessage(e));
    }
  }

  function confirmLogOut() {
    Alert.alert('Log out of Final Meal?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: logOut },
    ]);
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen} testID="settings-screen">
      <ScreenHeader title="Settings" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Section title="Account">
          <SettingsRow
            icon="edit"
            label="Edit profile"
            onPress={() => router.push('/settings/edit-profile')}
          />
          <SettingsRow icon="mail" label="Sign-in method" value={signInMethod} />
        </Section>
        <Section title="Preferences">
          <SettingsRow
            icon="bell"
            label="Notifications"
            onPress={() => router.push('/settings/notifications')}
          />
          <SettingsRow
            icon="lock"
            label="Privacy & safety"
            onPress={() => router.push('/settings/privacy')}
          />
          <SettingsRow
            icon="pin"
            label="Home city"
            value={profile?.homeCity?.label ?? 'Not set'}
            onPress={() => router.push('/settings/home-city')}
          />
        </Section>
        <Section title="Support">
          <SettingsRow
            icon="help"
            label="Help & feedback"
            onPress={() => void WebBrowser.openBrowserAsync(legalUrl('help', appLinkOrigin()))}
          />
          <SettingsRow
            icon="doc"
            label="Terms of Service"
            onPress={() => void WebBrowser.openBrowserAsync(legalUrl('terms', appLinkOrigin()))}
          />
          <SettingsRow
            icon="doc"
            label="Privacy Policy"
            onPress={() => void WebBrowser.openBrowserAsync(legalUrl('privacy', appLinkOrigin()))}
          />
        </Section>
        <View>
          <SettingsRow icon="logout" label="Log out" danger onPress={confirmLogOut} />
          {error ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
        </View>
        {version ? (
          <Pressable
            accessibilityRole="link"
            hitSlop={16}
            accessibilityLabel={`Final Meal · version ${version}`}
            onPress={() => router.push('/settings/about')}
          >
            <Text style={styles.version}>{`Final Meal · version ${version}`}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  content: { gap: 22, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  section: { gap: 4 },
  sectionLabel: {
    fontFamily: fontFamily.uiBold,
    fontSize: typeScale.label.size,
    letterSpacing: typeScale.label.letterSpacingEm * typeScale.label.size,
    textTransform: 'uppercase',
    color: colors.dim,
  },
  error: {
    paddingTop: 10,
    paddingHorizontal: 4,
    fontFamily: fontFamily.uiMedium,
    fontSize: 13,
    color: colors.danger,
  },
  version: { textAlign: 'center', fontFamily: fontFamily.ui, fontSize: 12, color: colors.dim },
});
