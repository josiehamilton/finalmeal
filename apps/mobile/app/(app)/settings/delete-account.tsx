import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ApiError,
  checkSession,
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

  async function finishDeleted() {
    try {
      // This device only: the account is already gone, so there is nothing to revoke elsewhere.
      await signOut(getSupabase(), 'local');
    } catch {
      // The account is deleted either way; the session goes with its next check.
    }
    Alert.alert('Your account is deleted.');
  }

  async function runDelete() {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setError(null);
    try {
      await deleteMyAccount(getSupabase());
    } catch (e) {
      // A lost response: the deletion went through, so the retry is refused. Gone counts as done.
      const gone = friendlyCode(e) === 'unknown' && (await checkSession(getSupabase())) === 'gone';
      if (!gone) {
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
    await finishDeleted();
  }

  function askToDelete() {
    Alert.alert('Delete your account for good?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void runDelete() },
    ]);
  }

  async function checkCode() {
    if (checking || deleting || !email) return;
    if (verified.current) {
      askToDelete();
      return;
    }
    setChecking(true);
    setError(null);
    try {
      await verifyEmailCode(getSupabase(), email, code);
      verified.current = true;
    } catch (e) {
      setError(friendlyMessage(e));
      setCode('');
      setChecking(false);
      return;
    }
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
