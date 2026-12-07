// delete-account: deletes the signed-in person's account for good, after a fresh sign-in code
// (spec §4). Order: storage files, then the auth user (every table row follows through the
// cascades). Safe to call again after a partial failure. The logic lives in
// ../_shared/account-deletion.ts (tested from Node); this file only wires in the environment.
import { handleDeleteAccount } from '../_shared/account-deletion.ts';

Deno.serve((request) => {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!url || !serviceKey) {
    return new Response(JSON.stringify({ error: 'not_configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return handleDeleteAccount(request, {
    fetch,
    url,
    serviceKey,
    nowSeconds: Math.floor(Date.now() / 1000),
  });
});
