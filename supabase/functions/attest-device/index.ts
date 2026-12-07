// attest-device: records a silent device check for the signed-in person (public.device_attestations),
// one input to earning trust (spec §4). Called by the app with the person's own token; the
// verifier comes from the ATTESTATION_VERIFIER secret (see _shared/attestation.ts). Talks to the
// database through PostgREST with plain fetch, so it has no imports from the network.
import { verifierFromEnv } from '../_shared/attestation.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'not_configured' }, 500);

  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401);

  // Who is asking: the auth server reads the caller's token.
  const who = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: serviceKey, Authorization: authorization },
  });
  if (!who.ok) return json({ error: 'unauthorized' }, 401);
  const userId = ((await who.json()) as { id?: string }).id;
  if (!userId) return json({ error: 'unauthorized' }, 401);

  let body: { platform?: unknown; token?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid_attestation' }, 400);
  }
  if (body.platform !== 'ios' && body.platform !== 'android') {
    return json({ error: 'invalid_attestation' }, 400);
  }
  const token = typeof body.token === 'string' ? body.token : null;

  try {
    const verifier = verifierFromEnv({
      ATTESTATION_VERIFIER: Deno.env.get('ATTESTATION_VERIFIER'),
      SUPABASE_URL: url,
    });
    const result = await verifier.verify({ platform: body.platform, token });
    const response = await fetch(`${url}/rest/v1/rpc/record_attestation`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_user_id: userId, p_platform: body.platform, p_result: result }),
    });
    if (response.ok) return json({ result: await response.json() });
    const text = await response.text();
    if (text.includes('attest_limit')) return json({ error: 'attest_limit' }, 429);
    if (text.includes('invalid_attestation')) return json({ error: 'invalid_attestation' }, 400);
    console.error('record_attestation failed', response.status, text);
    return json({ error: 'attest_failed' }, 500);
  } catch (error) {
    console.error('attest-device failed', error);
    return json({ error: 'attest_failed' }, 500);
  }
});
