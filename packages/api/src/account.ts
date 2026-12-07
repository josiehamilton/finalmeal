import type { FinalMealClient } from './client';
import { ApiError, isFetchFailure } from './errors';

/** Reads the `{ error }` code the function put in its response body, when there is one. */
async function functionErrorCode(error: { context?: unknown }): Promise<string | null> {
  const context = error.context;
  if (!(context instanceof Response)) return null;
  try {
    const body = (await context.clone().json()) as { error?: unknown };
    return typeof body.error === 'string' ? body.error : null;
  } catch {
    return null;
  }
}

/**
 * Deletes the signed-in person's account for good: files, profile, picks, follows, links, everything.
 * It needs a sign-in code entered in the last 10 minutes (`reauth_required` otherwise). It does not
 * sign out; the app does that once this resolves. Safe to call again after a failure.
 */
export async function deleteMyAccount(client: FinalMealClient): Promise<void> {
  const { error } = await client.functions.invoke('delete-account', { method: 'POST' });
  if (!error) return;
  const lostNetwork =
    error.name === 'FunctionsFetchError' || isFetchFailure(`${error.name}: ${error.message}`);
  if (lostNetwork) throw new ApiError(error.message, 'network');
  const code = await functionErrorCode(error as { context?: unknown });
  throw new ApiError(error.message, code === 'reauth_required' ? 'reauth_required' : 'unknown');
}
