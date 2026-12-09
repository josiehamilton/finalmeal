'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ApiError,
  createMyProfile,
  friendlyCode,
  friendlyMessage,
  getMyProfile,
  isUsernameAvailable,
  sendEmailCode,
  verifyEmailCode,
} from '@finalmeal/api';
import { USERNAME_PATTERN, normalizeEmail, suggestUsername } from '@finalmeal/core';
import { ArrowLeftIcon, CheckIcon } from '@/components/list/icons';
import { browserClient } from '@/lib/browser-client';
import { providerName } from '@/lib/oauth';
import { consumeStarted, parseAction, runPendingAction, safeNext } from '@/lib/pending-action';
import styles from './JoinFlow.module.css';

const STEPS = 4;
const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;
const USERNAME_DEBOUNCE_MS = 300;

type Availability = 'idle' | 'checking' | 'available' | 'taken' | 'invalid' | 'failed';

interface JoinFlowProps {
  /** The `next` parameter, untrusted; only a `/l/<slug>` path is ever followed. */
  next: string | null;
  /** The `do` parameter, untrusted. */
  action: string | null;
}

/** The four-step email sign-up (the onboarding screens' copy), then the save or follow the visitor started. */
const noSubscription = () => () => {};

export function JoinFlow({ next, action }: JoinFlowProps) {
  // False in the server render, true once the page is interactive: until then the button is off,
  // so a click cannot become a plain form submit that drops the address's parameters.
  const hydrated = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const router = useRouter();
  const target = safeNext(next);
  const pending = useMemo(() => parseAction(action), [action]);

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [checked, setChecked] = useState<{
    username: string;
    result: 'free' | 'taken' | 'failed';
  } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [verified, setVerified] = useState(false);
  // True once the person has shown they started this action: the list page's own button, the provider
  // they chose, or typing their email here. A bare link with a stored session asks first.
  const started = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Back from Apple or Google (or any earlier sign-in in this browser): skip the email and code.
  // A profile means finish at once; none means the name step, filled in from the provider when it shared one.
  const resumeStarted = useRef(false);
  // True once the person arrived already signed in: the code step was skipped, so Back leaves.
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    if (resumeStarted.current) return;
    resumeStarted.current = true;
    void (async () => {
      try {
        const { data } = await browserClient().auth.getSession();
        const user = data.session?.user;
        // Read (and spent) before anything else, so a marker never outlives this visit.
        const marked = consumeStarted(pending, next);
        if (!user) return;
        started.current = marked;
        setBusy(true);
        if (await getMyProfile(browserClient())) {
          await finish();
          return;
        }
        const name = providerName(user.user_metadata);
        if (name) {
          setFirstName(name.first);
          setLastName(name.last);
        }
        setVerified(true);
        setResumed(true);
        go(3);
        setBusy(false);
      } catch {
        // No usable session here: the email steps are still on screen.
        setBusy(false);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const code = digits.join('');
  const displayName = `${firstName.trim()} ${lastName.trim()}`.trim().slice(0, 60);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [secondsLeft > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // After a wrong code the boxes are enabled again only once `busy` clears; put the cursor back then.
  useEffect(() => {
    if (step === 2 && !busy && error) digitRefs.current[0]?.focus();
  }, [step, busy, error]);

  // The live handle check: the format at once, the server after a pause in typing.
  const formatOk = USERNAME_PATTERN.test(username);
  useEffect(() => {
    if (step !== 4 || !formatOk) return;
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const free = await isUsernameAvailable(browserClient(), username);
        if (alive) setChecked({ username, result: free ? 'free' : 'taken' });
      } catch (e) {
        if (!alive) return;
        setChecked({ username, result: 'failed' });
        setError(friendlyMessage(e));
      }
    }, USERNAME_DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [username, step, formatOk]);

  const availability: Availability =
    username === ''
      ? 'idle'
      : !formatOk
        ? 'invalid'
        : checked?.username !== username
          ? 'checking'
          : checked.result === 'free'
            ? 'available'
            : checked.result === 'taken'
              ? 'taken'
              : 'failed';

  function go(to: number) {
    setError(null);
    setStep(to);
  }

  function back() {
    if (step === 1 || (resumed && step === 3)) router.push(target);
    else go(step - 1);
  }

  async function finish() {
    // Something to do on the visitor's behalf, and nothing shows they asked for it: ask first.
    if ((pending.kind === 'save' || pending.kind === 'follow') && !started.current) {
      setConfirming(true);
      setBusy(false);
      return;
    }
    let result: Awaited<ReturnType<typeof runPendingAction>> = 'none';
    try {
      result = await runPendingAction(browserClient(), pending);
    } catch {
      // The account is made; a save or follow that did not go through is just not done.
    }
    if (target === '/') {
      setDone(true);
      setBusy(false);
      return;
    }
    router.replace(`${target}?joined=${result}${pending.kind === 'report' ? '&report=1' : ''}`);
  }

  async function sendCode() {
    if (busy) return;
    // Read from the field itself: text typed before the page finished loading is in the field, not in state.
    const typed = emailInput.current?.value ?? email;
    setBusy(true);
    setError(null);
    try {
      await sendEmailCode(browserClient(), typed);
      started.current = true;
      setEmail(normalizeEmail(typed));
      setVerified(false);
      setDigits(Array(CODE_LENGTH).fill(''));
      setSecondsLeft(RESEND_SECONDS);
      go(2);
    } catch (e) {
      setError(friendlyMessage(e));
    }
    setBusy(false);
  }

  async function confirmAction() {
    if (busy) return;
    started.current = true;
    setConfirming(false);
    setBusy(true);
    await finish();
  }

  async function resend() {
    if (busy || secondsLeft > 0) return;
    setBusy(true);
    setError(null);
    try {
      await sendEmailCode(browserClient(), email);
      setVerified(false);
      setDigits(Array(CODE_LENGTH).fill(''));
      setSecondsLeft(RESEND_SECONDS);
    } catch (e) {
      setError(friendlyMessage(e));
      if (friendlyCode(e) === 'rate_limited') setSecondsLeft(RESEND_SECONDS);
    }
    setBusy(false);
  }

  async function verify(entered: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (!verified) {
        await verifyEmailCode(browserClient(), email, entered);
        setVerified(true);
      }
    } catch (e) {
      setError(friendlyMessage(e));
      setDigits(Array(CODE_LENGTH).fill(''));
      setBusy(false);
      return;
    }
    try {
      const profile = await getMyProfile(browserClient());
      if (profile) {
        await finish();
        return;
      }
      go(3);
    } catch (e) {
      setError(friendlyMessage(e));
    }
    setBusy(false);
  }

  function nameStep() {
    setUsername((current) => current || suggestUsername(displayName));
    go(4);
  }

  async function createProfile() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await createMyProfile(browserClient(), { displayName, username });
    } catch (e) {
      const failure = friendlyCode(e);
      if (failure === 'username_taken') {
        setChecked({ username, result: 'taken' });
        setBusy(false);
        return;
      }
      if (failure === 'invalid_username') {
        setError(friendlyMessage(e));
        setBusy(false);
        return;
      }
      if (failure !== 'profile_exists') {
        setError(friendlyMessage(e));
        setBusy(false);
        return;
      }
    }
    await finish();
  }

  function setDigit(index: number, raw: string) {
    const entered = raw.replace(/\D/g, '');
    if (entered === '') {
      setDigits((d) => d.map((v, i) => (i === index ? '' : v)));
      return;
    }
    // A paste (or a code typed fast) fills this box and the ones after it.
    const next = [...digits];
    entered
      .slice(0, CODE_LENGTH - index)
      .split('')
      .forEach((ch, i) => {
        next[index + i] = ch;
      });
    setDigits(next);
    if (error) setError(null);
    const last = Math.min(index + entered.length, CODE_LENGTH - 1);
    digitRefs.current[last]?.focus();
    if (next.every((v) => v !== '')) void verify(next.join(''));
  }

  if (confirming) {
    const following = pending.kind === 'follow';
    return (
      <main className={styles.screen}>
        <div className={styles.form}>
          <div className={styles.body}>
            <div
              className={styles.confirm}
              role="dialog"
              aria-modal="true"
              aria-labelledby="join-confirm-title"
            >
              <h1 id="join-confirm-title" className={styles.title}>
                {following ? 'Finish following?' : 'Finish saving this dish?'}
              </h1>
              <p className={styles.sub}>
                {following
                  ? 'A link asked to follow this person for you. Tap Follow to confirm.'
                  : 'A link asked to save this dish to your list. Tap Save to confirm.'}
              </p>
              <div className={styles.confirmButtons}>
                <button
                  type="button"
                  className={styles.cta}
                  disabled={busy || !hydrated}
                  onClick={() => void confirmAction()}
                >
                  {following ? 'Follow' : 'Save'}
                </button>
                <button
                  type="button"
                  className={styles.notNow}
                  onClick={() => router.replace(target)}
                >
                  Not now
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (done) {
    return (
      <main className={styles.screen}>
        <div className={styles.body}>
          <div className={styles.titles}>
            <h1 className={styles.title}>You’re in.</h1>
            <p className={styles.sub}>Open Final Meal on your phone to choose your five.</p>
          </div>
        </div>
      </main>
    );
  }

  const taken = availability === 'taken';
  const usernameError = taken
    ? friendlyMessage(new ApiError('username_taken', 'username_taken'))
    : availability === 'invalid'
      ? friendlyMessage(new ApiError('invalid_username', 'invalid_username'))
      : null;

  const copy = {
    1: {
      title: 'What’s your email?',
      sub: 'We’ll send a code to sign you in. No passwords to remember.',
      cta: 'Send code',
    },
    2: {
      title: 'Check your email.',
      sub: `Enter the 6-digit code we sent to ${email}.`,
      cta: 'Verify',
    },
    3: {
      title: 'What should we call you?',
      sub: 'This shows on your profile and on every pick.',
      cta: 'Continue',
    },
    4: {
      title: 'Claim your handle.',
      sub: 'This is how friends find your Final Meal.',
      cta: 'Continue',
    },
  }[step as 1 | 2 | 3 | 4];
  const incomplete =
    step === 1
      ? false
      : step === 2
        ? code.length !== CODE_LENGTH && !verified
        : step === 3
          ? firstName.trim() === ''
          : !formatOk || taken || availability === 'checking';

  function submit() {
    if (incomplete) return;
    if (step === 1) void sendCode();
    else if (step === 2) void verify(code);
    else if (step === 3) nameStep();
    else void createProfile();
  }

  return (
    <main className={styles.screen}>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className={styles.bar}>
          <button type="button" className={styles.back} aria-label="Back" onClick={back}>
            <ArrowLeftIcon size={21} />
          </button>
          <div
            className={styles.progress}
            role="progressbar"
            aria-label="Sign-up progress"
            aria-valuemin={1}
            aria-valuemax={STEPS}
            aria-valuenow={step}
          >
            {Array.from({ length: STEPS }, (_, i) => (
              <span key={i} className={i < step ? styles.segmentOn : styles.segment} />
            ))}
          </div>
          <span className={styles.barSpacer} />
        </div>

        <div className={styles.body}>
          <div className={styles.titles}>
            <span className={styles.step}>
              Step {step} of {STEPS}
            </span>
            <h1 className={styles.title}>{copy.title}</h1>
            <p className={styles.sub}>{copy.sub}</p>
          </div>

          {step === 1 ? (
            <label className={styles.field}>
              <span className={styles.label}>Email</span>
              <span className={styles.input}>
                <input
                  type="email"
                  name="email"
                  ref={emailInput}
                  defaultValue={email}
                  placeholder="you@example.com"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoFocus
                />
              </span>
            </label>
          ) : null}

          {step === 2 ? (
            <>
              <div className={styles.digits}>
                {digits.map((value, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      digitRefs.current[i] = el;
                    }}
                    className={error ? `${styles.digit} ${styles.digitError}` : styles.digit}
                    aria-label={`Digit ${i + 1}`}
                    inputMode="numeric"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    value={value}
                    autoFocus={i === 0}
                    disabled={busy}
                    onChange={(e) => setDigit(i, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && value === '' && i > 0) {
                        digitRefs.current[i - 1]?.focus();
                      }
                    }}
                  />
                ))}
              </div>
              <div className={styles.row}>
                {secondsLeft > 0 ? (
                  <span className={styles.countdown}>
                    Resend in 0:{String(secondsLeft).padStart(2, '0')}
                  </span>
                ) : (
                  <button type="button" className={styles.link} onClick={resend} disabled={busy}>
                    Resend code
                  </button>
                )}
                <button type="button" className={styles.link} onClick={() => go(1)}>
                  Change email
                </button>
              </div>
            </>
          ) : null}

          {step === 3 ? (
            <div className={styles.fields}>
              <label className={styles.field}>
                <span className={styles.label}>First name</span>
                <span className={styles.input}>
                  <input
                    type="text"
                    value={firstName}
                    autoComplete="given-name"
                    autoFocus
                    maxLength={60}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </span>
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Last name</span>
                <span className={styles.input}>
                  <input
                    type="text"
                    value={lastName}
                    autoComplete="family-name"
                    maxLength={60}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </span>
              </label>
            </div>
          ) : null}

          {step === 4 ? (
            <>
              <label className={styles.field}>
                <span className={styles.label}>Username</span>
                <span className={taken ? `${styles.input} ${styles.inputError}` : styles.input}>
                  <span className={styles.prefix} aria-hidden="true">
                    @
                  </span>
                  <input
                    type="text"
                    value={username}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoFocus
                    onChange={(e) => setUsername(e.target.value.replace(/^@+/, ''))}
                  />
                  {availability === 'available' ? (
                    <span className={styles.available}>
                      <CheckIcon size={16} />
                      Available
                    </span>
                  ) : null}
                </span>
              </label>
              {usernameError ? (
                <p className={styles.error} role="alert">
                  {usernameError}
                </p>
              ) : null}
              <p className={styles.helper}>
                Letters, numbers and underscores. You can change it later.
              </p>
            </>
          ) : null}
        </div>

        <div className={styles.footer}>
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className={styles.cta} disabled={incomplete || busy || !hydrated}>
            {copy.cta}
          </button>
          {step === 1 ? <p className={styles.note}>We never share your email.</p> : null}
        </div>
      </form>
    </main>
  );
}
