import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';

export const OFFLINE_COPY = 'You’re offline. Showing what you saw last.';

/** Said above anything that is the saved copy rather than a fresh load. */
export function OfflineBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View
      testID="offline-banner"
      style={[styles.banner, style]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.text}>{OFFLINE_COPY}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.ash,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  text: { fontFamily: fontFamily.uiMedium, fontSize: 13, color: colors.bone },
});
