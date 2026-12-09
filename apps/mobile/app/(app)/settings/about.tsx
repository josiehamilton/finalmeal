import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CREDITS, legalUrl } from '@finalmeal/core';
import { colors, typeScale } from '@finalmeal/ui-tokens';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { SettingsRow } from '../../../src/components/SettingsRow';
import { fontFamily } from '../../../src/lib/fonts';
import { appLinkOrigin } from '../../../src/lib/link-origin';

/** About: the version, the credits the data licences ask for, and the two legal pages. */
export default function About() {
  const router = useRouter();
  const version = Constants.expoConfig?.version;
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen} testID="about-screen">
      <ScreenHeader title="About" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {version ? <Text style={styles.version}>{`Final Meal · version ${version}`}</Text> : null}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Credits</Text>
          {CREDITS.map((credit) => (
            <View key={credit.title} style={styles.credit}>
              <Text style={styles.creditTitle}>{credit.title}</Text>
              <Text style={styles.creditBody}>{credit.body}</Text>
            </View>
          ))}
        </View>
        <View>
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
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  content: { gap: 22, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  version: { fontFamily: fontFamily.uiMedium, fontSize: 14, color: colors.smoke },
  section: { gap: 10 },
  sectionLabel: {
    fontFamily: fontFamily.uiBold,
    fontSize: typeScale.label.size,
    letterSpacing: typeScale.label.letterSpacingEm * typeScale.label.size,
    textTransform: 'uppercase',
    color: colors.dim,
  },
  credit: { gap: 2 },
  creditTitle: { fontFamily: fontFamily.uiBold, fontSize: 14, color: colors.bone },
  creditBody: { fontFamily: fontFamily.ui, fontSize: 13, lineHeight: 19, color: colors.smoke },
});
