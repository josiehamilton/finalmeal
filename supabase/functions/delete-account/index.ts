// delete-account: deletes the signed-in person's account for good, after a fresh sign-in code
// (spec §4). Order: storage files, then the auth user (every table row follows through the
// cascades). When the body carries an Apple authorization code, the person's Sign in with Apple
// grant is revoked first (App Store rule). Safe to call again after a partial failure. The logic, including the method and
// configuration checks, lives in ../_shared/account-deletion.ts (tested from Node); this file
// only wires in the environment.
import { handleDeleteAccount } from '../_shared/account-deletion.ts';

// Sign in with Apple revocation is on only when all three Apple secrets are set.
function appleFromEnv() {
  const teamId = Deno.env.get('APPLE_TEAM_ID');
  const keyId = Deno.env.get('APPLE_SIGN_IN_KEY_ID');
  const privateKey = Deno.env.get('APPLE_SIGN_IN_PRIVATE_KEY');
  if (!teamId || !keyId || !privateKey) return undefined;
  return {
    teamId,
    keyId,
    // `supabase secrets set` can deliver the key with literal `\n` sequences.
    privateKeyPem: privateKey.replace(/\\n/g, '\n'),
    clientId: Deno.env.get('IOS_BUNDLE_ID') || 'app.finalmeal',
  };
}

Deno.serve((request) =>
  handleDeleteAccount(request, {
    fetch,
    url: Deno.env.get('SUPABASE_URL'),
    serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    nowSeconds: Math.floor(Date.now() / 1000),
    apple: appleFromEnv(),
  }),
);
