import { isPlausibleEmail, normalizeEmail } from '@finalmeal/core';
import { ApiError, throwIfError } from './errors';
import type { FinalMealClient } from './client';

/** Sends a 6-digit sign-in code to `email`, creating the account on first use. */
export async function sendEmailCode(client: FinalMealClient, email: string): Promise<void> {
  if (!isPlausibleEmail(email)) throw new ApiError('Invalid email address', 'invalid_email');
  const { error } = await client.auth.signInWithOtp({
    email: normalizeEmail(email),
    options: { shouldCreateUser: true },
  });
  // The backend's own address check disagreeing with ours is still just "not an email".
  if (error?.code === 'validation_failed') throw new ApiError(error.message, 'invalid_email');
  throwIfError(error);
}

/** Signs in with the code from the email. */
export async function verifyEmailCode(
  client: FinalMealClient,
  email: string,
  code: string,
): Promise<void> {
  const { error } = await client.auth.verifyOtp({
    email: normalizeEmail(email),
    token: code.trim(),
    type: 'email',
  });
  // The auth server answers a wrong code and an expired one identically (403 otp_expired,
  // "Token has expired or is invalid"), so a 403 here is always shown as "that code didn't work".
  // A new ApiError, not a spread: an AuthApiError's message is not an own enumerable property.
  if (error?.status === 403) throw new ApiError(error.message, 'invalid_code');
  throwIfError(error);
}

/** What a provider's native sheet hands back. `nonce` is the raw nonce (Apple hashes it first). */
export interface IdTokenInput {
  provider: 'apple' | 'google';
  token: string;
  nonce?: string;
}

/**
 * Signs in (or up) with an ID token from Apple's or Google's native sheet. Any auth failure is
 * `sign_in_failed`; an outage or rate limit keeps its own code. Never logs or echoes the token.
 */
export async function signInWithIdToken(
  client: FinalMealClient,
  input: IdTokenInput,
): Promise<void> {
  let error: Parameters<typeof throwIfError>[0];
  try {
    ({ error } = await client.auth.signInWithIdToken({
      provider: input.provider,
      token: input.token,
      ...(input.nonce ? { nonce: input.nonce } : {}),
    }));
  } catch {
    throw new ApiError('Sign-in failed', 'sign_in_failed');
  }
  try {
    throwIfError(error);
  } catch (e) {
    if (e instanceof ApiError && ['network', 'timeout', 'rate_limited'].includes(e.code)) throw e;
    throw new ApiError('Sign-in failed', 'sign_in_failed');
  }
}

/** Failures of a redirect sign-in are all `sign_in_failed`, except an outage or rate limit. */
function asSignInFailure(error: Parameters<typeof throwIfError>[0]): void {
  try {
    throwIfError(error);
  } catch (e) {
    if (e instanceof ApiError && ['network', 'timeout', 'rate_limited'].includes(e.code)) throw e;
    throw new ApiError('Sign-in failed', 'sign_in_failed');
  }
}

/**
 * Starts a sign-in with Apple or Google through the browser (PKCE): the browser leaves for the
 * provider and comes back to `redirectTo` with a `code`. The client must use `flowType: 'pkce'`.
 */
export async function signInWithProvider(
  client: FinalMealClient,
  provider: 'apple' | 'google',
  redirectTo: string,
): Promise<void> {
  let error: Parameters<typeof throwIfError>[0];
  try {
    ({ error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo } }));
  } catch {
    throw new ApiError('Sign-in failed', 'sign_in_failed');
  }
  asSignInFailure(error);
}

/** Finishes a redirect sign-in: trades the `code` in the return address for a session. Never logs the code. */
export async function exchangeAuthCode(client: FinalMealClient, code: string): Promise<void> {
  let error: Parameters<typeof throwIfError>[0];
  try {
    ({ error } = await client.auth.exchangeCodeForSession(code));
  } catch {
    throw new ApiError('Sign-in failed', 'sign_in_failed');
  }
  asSignInFailure(error);
}

/** Signs out everywhere by default, or on this device only (works without the network). */
export async function signOut(
  client: FinalMealClient,
  scope: 'global' | 'local' = 'global',
): Promise<void> {
  const { error } = await client.auth.signOut({ scope });
  throwIfError(error);
}

/**
 * Asks the server whether the stored sign-in still belongs to a real account. 'gone' only when the
 * server says so (the user was deleted, or the token was revoked or is invalid), never for a network
 * failure, a timeout or a server error: those return 'unknown' so the session is kept.
 */
export async function checkSession(client: FinalMealClient): Promise<'valid' | 'gone' | 'unknown'> {
  try {
    const { data, error } = await client.auth.getUser();
    if (!error) return data.user ? 'valid' : 'gone';
    if (error.name === 'AuthSessionMissingError') return 'gone';
    const status = error.status ?? 0;
    return status === 400 || status === 401 || status === 403 || status === 404
      ? 'gone'
      : 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * After a deletion whose answer was lost: does the account still exist? 'gone' only when the server
 * says the user no longer exists (a 403 `user_not_found` or a 404). A session that is gone for any
 * other reason (revoked, expired) is 'session_gone', which is not proof the account was deleted.
 * A network failure, a timeout or a server error is 'unknown'.
 */
export async function checkAccountGone(
  client: FinalMealClient,
): Promise<'gone' | 'session_gone' | 'present' | 'unknown'> {
  try {
    const { data, error } = await client.auth.getUser();
    if (!error) return data.user ? 'present' : 'session_gone';
    const status = error.status ?? 0;
    if (status === 404 || (status === 403 && error.code === 'user_not_found')) return 'gone';
    if (error.name === 'AuthSessionMissingError') return 'session_gone';
    return status === 400 || status === 401 || status === 403 ? 'session_gone' : 'unknown';
  } catch {
    return 'unknown';
  }
}
