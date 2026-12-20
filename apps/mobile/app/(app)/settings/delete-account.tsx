import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ApiError,
  checkAccountGone,
  deleteMyAccount,
  friendlyCode,
  friendlyMessage,
  sendEmailCode,
  signOut,
  verifyEmailCode,
} from '@finalmeal/api';
import { colors } from '@finalmeal/ui-tokens';
import { CODE_LENGTH, CodeInput } from '../../../src/components/CodeInput';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { useDownloadMyData } from '../../../src/lib/export-file';
import { fontFamily } from '../../../src/lib/fonts';
import { useBlockBack, useBlockSwipeBack } from '../../../src/lib/use-block-back';
import { forgetAttestation } from '../../../src/lib/attestation';
import { clearCached } from '../../../src/lib/offline-cache';
import { clearCityOffers } from '../../../src/state/city-share-offer';
import { appleAuthorizationCodeForDeletion } from '../../../src/lib/social-sign-in';
import { getSupabase } from '../../../src/lib/supabase';
import { useSession } from '../../../src/providers/SessionProvider';

const RESEND_SECONDS = 30;

/**
 * Delete account: a fresh email code first (the server only deletes after a sign-in code from the
 * last 10 minutes), then one more question, then it is gone for good. The sign-in gate sends the
 * signed-out person to Welcome, so this screen never navigates after deleting.
 */
export default function DeleteAccount() {
  const router = useRouter();
  const { session } = useSession();
  const email = session?.user.email ?? null;
  const userId = session?.user.id ?? null;
  // `providers` lists every way the account signs in; older sessions only have `provider`.
  const meta = session?.user.app_metadata;
  const hasApple = (Array.isArray(meta?.providers) ? meta.providers : [meta?.provider]).some(
    (p) => p === 'apple',
  );
  const downloadData = useDownloadMyData();

  const [step, setStep] = useState<'start' | 'code'>('start');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  // A checked code is spent: asking again after Cancel must not send it to the server twice.
  const verified = useRef(false);
  // Held in a ref so a second tap in the same moment cannot start a second deletion.
  const deletingRef = useRef(false);
  const checkingRef = useRef(false);

  useBlockBack(deleting);
  useBlockSwipeBack(deleting);

  const counting = step === 'code' && secondsLeft > 0;
  useEffect(() => {
    if (!counting) return;
    const id = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [counting]);

  async function sendCode() {
    if (sending) return;
    setError(null);
    if (!email) {
      setError(friendlyMessage(new ApiError('No email on this session', 'unknown')));
      return;
    }
    setSending(true);
    try {
      await sendEmailCode(getSupabase(), email);
      verified.current = false;
      setCode('');
      setSecondsLeft(RESEND_SECONDS);
      setStep('code');
    } catch (e) {
      setError(friendlyMessage(e));
      if (step === 'code' && friendlyCode(e) === 'rate_limited') setSecondsLeft(RESEND_SECONDS);
    } finally {
      setSending(false);
    }
  }

  /** Signs out on this device only; the sign-in gate then shows Welcome. */
  async function leave(): Promise<boolean> {
    // The account is gone whether or not signing out works: its saved copies must not be left on
    // the phone, or an offline launch could open the Feed from them.
    await clearCached();
    if (userId) await forgetAttestation(userId);
    if (userId) await clearCityOffers(userId);
    try {
      await signOut(getSupabase(), 'local');
      return true;
    } catch {
      // Still signed in on this device, though the account may be gone: go to Welcome ourselves.
      deletingRef.current = false;
      setDeleting(false);
      router.replace('/welcome');
      return false;
    }
  }

  async function runDelete() {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setError(null);
    try {
      // An Apple account on an iPhone gets Apple's fresh code so the server can revoke the sign-in.
      let appleAuthorizationCode: string | undefined;
      if (hasApple) {
        const apple = await appleAuthorizationCodeForDeletion();
        if (apple === 'cancelled') {
          deletingRef.current = false;
          setDeleting(false);
          return;
        }
        if (apple) appleAuthorizationCode = apple;
      }
      if (appleAuthorizationCode) {
        await deleteMyAccount(getSupabase(), { appleAuthorizationCode });
      } else {
        await deleteMyAccount(getSupabase());
      }
    } catch (e) {
      // A lost response: the deletion went through, so the retry is refused.
      const lost =
        friendlyCode(e) === 'unknown' ? await checkAccountGone(getSupabase()) : 'present';
      if (lost === 'session_gone') {
        // The session is gone but nothing proves the account is: sign out without claiming it.
        await leave();
        return;
      }
      if (lost !== 'gone') {
        setError(friendlyMessage(e));
        if (friendlyCode(e) === 'reauth_required') {
          verified.current = false;
          setCode('');
          setStep('start');
        }
        deletingRef.current = false;
        setDeleting(false);
        return;
      }
    }
    if (await leave()) Alert.alert('Your account is deleted.');
  }

  function askToDelete() {
    Alert.alert('Delete your account for good?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void runDelete() },
    ]);
  }

  async function checkCode() {
    if (checkingRef.current || deletingRef.current || !email) return;
    if (verified.current) {
      askToDelete();
      return;
    }
    checkingRef.current = true;
    setChecking(true);
    setError(null);
    try {
      await verifyEmailCode(getSupabase(), email, code);
      verified.current = true;
    } catch (e) {
      setError(friendlyMessage(e));
      setCode('');
      checkingRef.current = false;
      setChecking(false);
      return;
    }
    checkingRef.current = false;
    setChecking(false);
    askToDelete();
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <ScreenHeader title="Delete account" onBack={() => router.back()} backDisabled={deleting} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title} accessibilityRole="header">
          Delete your Final Meal?
        </Text>
        <Text style={styles.body}>
          This deletes your profile, your five, your Honorable Mentions, photos, saves, follows and
          shared links for good. Links you’ve shared stop working. It can’t be undone.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Download my data first"
          accessibilityState={{ disabled: downloadData.busy || deleting }}
          disabled={downloadData.busy || deleting}
          onPress={() => void downloadData.download()}
          hitSlop={8}
          style={styles.downloadFirst}
        >
          <Text style={styles.downloadFirstLabel}>
            {downloadData.busy ? 'Preparing…' : 'Download my data first'}
          </Text>
        </Pressable>
        {downloadData.error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {downloadData.error}
          </Text>
        ) : null}

        {step === 'start' ? (
          <View style={styles.block}>
            <PrimaryButton label="Email me a code" onPress={() => void sendCode()} busy={sending} />
          </View>
        ) : (
          <View style={styles.block}>
            <Text style={styles.prompt}>Enter the 6-digit code we sent to {email}.</Text>
            <CodeInput
              value={code}
              onChange={(next) => {
                setCode(next);
                if (error) setError(null);
              }}
              onComplete={() => {}}
              hasError={error !== null}
              disabled={checking || deleting}
              autoFocus
            />
            {counting ? (
              <Text
                style={styles.countdown}
              >{`Resend in 0:${String(secondsLeft).padStart(2, '0')}`}</Text>
            ) : (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Resend code"
                onPress={() => void sendCode()}
                disabled={sending || deleting}
                hitSlop={8}
                style={styles.resend}
              >
                <Text style={styles.link}>Resend code</Text>
              </Pressable>
            )}
            <PrimaryButton
              label="Delete my account"
              variant="danger"
              onPress={() => void checkCode()}
              disabled={code.length !== CODE_LENGTH && !verified.current}
              busy={checking || deleting}
            />
          </View>
        )}
        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  content: { gap: 16, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 34,
    lineHeight: 34 * 1.1,
    color: colors.bone,
  },
  body: { fontFamily: fontFamily.ui, fontSize: 15, lineHeight: 15 * 1.5, color: colors.smoke },
  downloadFirst: { alignSelf: 'flex-start', paddingVertical: 4 },
  downloadFirstLabel: { fontFamily: fontFamily.uiBold, fontSize: 14, color: colors.emberGlow },
  block: { gap: 16, paddingTop: 8 },
  prompt: { fontFamily: fontFamily.ui, fontSize: 15, lineHeight: 15 * 1.5, color: colors.bone },
  countdown: { fontFamily: fontFamily.ui, fontSize: 14, color: colors.dim },
  resend: { alignSelf: 'flex-start' },
  link: { fontFamily: fontFamily.uiSemiBold, fontSize: 14, color: colors.smoke },
  error: {
    fontFamily: fontFamily.uiMedium,
    fontSize: 13,
    lineHeight: 13 * 1.4,
    color: colors.danger,
  },
});
