import { Stack } from 'expo-router';
import { colors } from '@finalmeal/ui-tokens';
import { SignedOutRedirect } from '../../src/components/SignedOutRedirect';
import { useSession } from '../../src/providers/SessionProvider';

/**
 * The signed-in app: the tab bar (the (tabs) group) with the Settings screens pushed on top of
 * it, so the tab bar hides while you are in Settings. The centre + opens the Add-a-dish flow
 * (the add group) as a modal over everything. If the session disappears while someone is
 * in here (sign-out, expiry), send them back to Welcome. A list link opened while signed out is kept
 * for after sign-in (see SignedOutRedirect).
 */
export default function AppLayout() {
  const { session, loading } = useSession();
  if (!loading && !session) return <SignedOutRedirect />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.night } }}>
      <Stack.Screen name="add" options={{ presentation: 'modal' }} />
      <Stack.Screen name="share/city-prompt" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
