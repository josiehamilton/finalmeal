import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { filterForChip } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { SkullMark } from '../../../src/components/SkullMark';
import { fontFamily } from '../../../src/lib/fonts';
import { useQuickShare } from '../../../src/state/quick-share';

/**
 * Offered once, the first time a city has three of your picks: send that city's list to someone.
 * Shares the same city list (and link) as the Share hub's city chip.
 */
export default function CityPrompt() {
  const router = useRouter();
  const { city, name } = useLocalSearchParams<{ city?: string; name?: string }>();
  const quick = useQuickShare();
  const label = name || city?.split('|')[0] || '';
  const missing = !city || !label;
  useEffect(() => {
    if (missing) router.dismiss();
  }, [missing, router]);
  if (missing) return null;

  async function share() {
    if (quick.busy) return;
    const filter = filterForChip({ kind: 'city', value: city!, label, count: 0 }, []);
    if (!filter) return;
    if (await quick.share(filter, { city: label })) router.dismiss();
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.body}>
        <SkullMark size={44} color={colors.emberGlow} />
        <Text style={styles.title} accessibilityRole="header">
          {`Your ${label} picks`}
        </Text>
        <Text
          style={styles.text}
        >{`Know someone heading to ${label}? Send them where to eat.`}</Text>
        {quick.error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {quick.error}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        <PrimaryButton
          label={`Share your ${label} picks`}
          onPress={() => void share()}
          busy={quick.busy}
        />
        <PrimaryButton label="Not now" variant="ghost" onPress={() => router.dismiss()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ash, paddingHorizontal: 24, paddingBottom: 12 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 30,
    color: colors.bone,
    textAlign: 'center',
  },
  text: {
    fontFamily: fontFamily.ui,
    fontSize: 16,
    lineHeight: 23,
    color: colors.smoke,
    textAlign: 'center',
  },
  error: {
    fontFamily: fontFamily.uiMedium,
    fontSize: 13,
    color: colors.danger,
    textAlign: 'center',
  },
  actions: { gap: 10 },
});
