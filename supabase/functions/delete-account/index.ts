// delete-account: deletes the signed-in person's account for good, after a fresh sign-in code
// (spec §4). Order: storage files, then the auth user (every table row follows through the
// cascades). Safe to call again after a partial failure. Plain fetch, no network imports.
import { deleteAuthUser, isFreshSignIn, removeUserFiles } from '../_shared/account-deletion.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function jwtPayload(authorization: string): unknown {
  try {
    const part = authorization.slice('Bearer '.length).split('.')[1] ?? '';
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
  } catch {
    return null;
  }
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'not_configured' }, 500);

  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401);

  const who = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: serviceKey, Authorization: authorization },
  });
  if (!who.ok) return json({ error: 'unauthorized' }, 401);
  const userId = ((await who.json()) as { id?: string }).id;
  if (!userId) return json({ error: 'unauthorized' }, 401);

  if (!isFreshSignIn(jwtPayload(authorization), Math.floor(Date.now() / 1000))) {
    return json({ error: 'reauth_required' }, 403);
  }

  try {
    const deps = { fetch, url, serviceKey };
    await removeUserFiles(deps, userId);
    await deleteAuthUser(deps, userId);
    return json({ deleted: true });
  } catch (error) {
    console.error('delete-account failed', error);
    return json({ error: 'delete_failed' }, 500);
  }
});
