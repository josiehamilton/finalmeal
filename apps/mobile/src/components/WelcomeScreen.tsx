import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { ApiError, friendlyCode, friendlyMessage } from '@finalmeal/api';
import { WORDMARK_TEXT, colors, typeScale } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { routeAfterSignIn } from '../lib/route-after-sign-in';
import {
  isAppleSignInAvailable,
  isGoogleSignInAvailable,
  signInWithApple,
  signInWithGoogle,
} from '../lib/social-sign-in';
import { getSupabase } from '../lib/supabase';
import { useSession } from '../providers/SessionProvider';
import { PrimaryButton } from './PrimaryButton';
import { SkullMark } from './SkullMark';
import { WelcomeMap } from './WelcomeMap';

interface WelcomeScreenProps {
  /** Friendly copy shown above the buttons, for example when the profile could not be loaded. */
  notice?: string | null;
  /** Adds a "Try again" button under the notice. */
  onRetry?: () => void;
  retrying?: boolean;
}

function MailIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Rect x={2} y={4} width={20} height={16} rx={2} stroke={colors.white} strokeWidth={1.75} />
      <Path
        d="m22 6-10 7L2 6"
        stroke={colors.white}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** An outage keeps its own message; any other failure reads as the sign-in copy. */
function signInMessage(e: unknown): string {
  const code = friendlyCode(e);
  return code === 'network' || code === 'timeout' || code === 'rate_limited'
    ? friendlyMessage(e)
    : friendlyMessage(new ApiError('Sign-in failed', 'sign_in_failed'));
}

/** The canvas "Welcome" board, map version, with Apple and Google when the build has them. */
export function WelcomeScreen({ notice, onRetry, retrying = false }: WelcomeScreenProps) {
  const router = useRouter();
  const { refreshProfile, session } = useSession();
  const sessionUserId = session?.user?.id ?? null;
  const toEmail = () => router.push('/email');
  const [appleAvailable, setAppleAvailable] = useState(false);
  const googleAvailable = isGoogleSignInAvailable();
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  // A state update lands after a second tap could already have started a second sheet.
  const running = useRef(false);
  // Once Supabase has signed the person in, a failed profile read is retried without asking Apple
  // or Google again (Apple only shares the name the first time).
  const signedIn = useRef<{ first: string; last: string; userId: string } | null>(null);

  useEffect(() => {
    let live = true;
    void isAppleSignInAvailable().then((ok) => {
      if (live) setAppleAvailable(ok);
    });
    return () => {
      live = false;
    };
  }, []);

  // The kept result belongs to one session: drop it when that session ends or changes hands.
  useEffect(() => {
    if (signedIn.current && signedIn.current.userId !== sessionUserId) signedIn.current = null;
  }, [sessionUserId]);

  async function currentUserId(): Promise<string | null> {
    const { data } = await getSupabase().auth.getSession();
    return data.session?.user?.id ?? null;
  }

  async function provider(run: () => Promise<{ first: string; last: string } | 'cancelled'>) {
    if (running.current) return;
    running.current = true;
    setSigningIn(true);
    setSignInError(null);
    try {
      // Reuse a kept result only while the session is still the person it was made for.
      let kept = signedIn.current;
      if (kept && kept.userId !== (await currentUserId())) kept = signedIn.current = null;
      let result: { first: string; last: string };
      if (kept) {
        result = kept;
      } else {
        const fresh = await run();
        if (fresh === 'cancelled') return;
        result = fresh;
        signedIn.current = { ...fresh, userId: (await currentUserId()) ?? '' };
      }
      const profile = await refreshProfile();
      signedIn.current = null;
      const href = routeAfterSignIn(profile);
      // A new person (no profile yet) starts at the name step, with Apple's name filled in.
      if (href === '/name' && (result.first || result.last)) {
        const params = [
          result.first ? `first=${encodeURIComponent(result.first)}` : '',
          result.last ? `last=${encodeURIComponent(result.last)}` : '',
        ].filter(Boolean);
        router.replace(`/name?${params.join('&')}`);
      } else {
        router.replace(href);
      }
    } catch (e) {
      setSignInError(signInMessage(e));
    } finally {
      running.current = false;
      setSigningIn(false);
    }
  }

  const withApple = () =>
    provider(async () => {
      const result = await signInWithApple(getSupabase());
      return result === 'cancelled'
        ? result
        : { first: result.givenName ?? '', last: result.familyName ?? '' };
    });
  const withGoogle = () =>
    provider(async () => {
      const result = await signInWithGoogle(getSupabase());
      return result === 'cancelled' ? result : { first: '', last: '' };
    });

  return (
    <View style={styles.screen}>
      <ScrollView
        bounces={false}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View>
          <WelcomeMap />
          <SafeAreaView edges={['top']} style={styles.brandSlot} pointerEvents="none">
            <View style={styles.brand}>
              <SkullMark size={22} color={colors.ember} />
              <Text style={styles.wordmark}>{WORDMARK_TEXT}</Text>
            </View>
          </SafeAreaView>
        </View>

        <View style={styles.copy}>
          <Text style={styles.title} accessibilityRole="header">
            Eat where people would eat their last meal.
          </Text>
          <Text style={styles.subtitle}>
            Every pin is someone’s favourite dish, not a star rating.
          </Text>
        </View>

        <SafeAreaView edges={['bottom']} style={styles.actions}>
          {notice ? (
            <Text style={styles.notice} accessibilityRole="alert">
              {notice}
            </Text>
          ) : null}
          {notice && onRetry ? (
            <PrimaryButton label="Try again" variant="ghost" busy={retrying} onPress={onRetry} />
          ) : null}
          {signInError ? (
            <Text style={styles.notice} accessibilityRole="alert">
              {signInError}
            </Text>
          ) : null}
          {appleAvailable ? (
            <PrimaryButton
              label="Continue with Apple"
              variant="light"
              disabled={signingIn}
              onPress={withApple}
            />
          ) : null}
          {googleAvailable ? (
            <PrimaryButton
              label="Continue with Google"
              variant="ghost"
              disabled={signingIn}
              onPress={withGoogle}
            />
          ) : null}
          <PrimaryButton label="Continue with email" icon={<MailIcon />} onPress={toEmail} />
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Already have an account? Log in"
            onPress={toEmail}
            hitSlop={8}
            style={styles.loginRow}
          >
            <Text style={styles.login}>
              Already have an account? <Text style={styles.loginLink}>Log in</Text>
            </Text>
          </Pressable>
        </SafeAreaView>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  scroll: { flexGrow: 1 },
  brandSlot: { position: 'absolute', top: 0, left: 0, right: 0 },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 20,
    paddingHorizontal: 28,
  },
  wordmark: {
    fontFamily: fontFamily.wordmark,
    fontSize: 25,
    lineHeight: 25,
    letterSpacing: typeScale.wordmark.letterSpacingEm * 25,
    color: colors.bone,
  },
  copy: { flex: 1, gap: 12, paddingTop: 22, paddingHorizontal: 28, paddingBottom: 20 },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 36,
    lineHeight: 36 * 1.1,
    letterSpacing: -0.01 * 36,
    color: colors.bone,
  },
  subtitle: {
    fontFamily: fontFamily.ui,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.size * typeScale.body.lineHeight,
    color: colors.smoke,
  },
  actions: { gap: 12, paddingHorizontal: 24, paddingBottom: 8 },
  notice: {
    fontFamily: fontFamily.uiMedium,
    fontSize: 14,
    lineHeight: 14 * 1.4,
    color: colors.danger,
    textAlign: 'center',
  },
  loginRow: { alignItems: 'center', paddingVertical: 4 },
  login: { fontFamily: fontFamily.ui, fontSize: 14, color: colors.smoke },
  loginLink: { fontFamily: fontFamily.uiBold, color: colors.bone },
});
