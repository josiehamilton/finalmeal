// attest-device logic: records a silent device check for the signed-in person
// (public.device_attestations), one input to earning trust (spec §4). Called by the app with the
// person's own token. With the `real` verifier a token must come with a one-time challenge the
// server issued to this person (consume_attestation_challenge); anything else records `failed`.
// Talks to the database through PostgREST with plain fetch. index.ts only wires in the environment.
import type { Verifier } from './attestation.ts';

export interface AttestDeviceDeps {
  fetch: typeof fetch;
  url: string | undefined;
  serviceKey: string | undefined;
  verifier: Verifier;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export async function handleAttestDevice(
  request: Request,
  deps: AttestDeviceDeps,
): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const { url, serviceKey } = deps;
  if (!url || !serviceKey) return json({ error: 'not_configured' }, 500);

  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401);

  // Who is asking: the auth server reads the caller's token.
  const who = await deps.fetch(`${url}/auth/v1/user`, {
    headers: { apikey: serviceKey, Authorization: authorization },
  });
  if (!who.ok) return json({ error: 'unauthorized' }, 401);
  const userId = ((await who.json()) as { id?: string }).id;
  if (!userId) return json({ error: 'unauthorized' }, 401);

  let body: { platform?: unknown; token?: unknown; challenge?: unknown; keyId?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid_attestation' }, 400);
  }
  if (body.platform !== 'ios' && body.platform !== 'android') {
    return json({ error: 'invalid_attestation' }, 400);
  }
  const platform = body.platform;
  const token = typeof body.token === 'string' ? body.token : null;
  const challenge = typeof body.challenge === 'string' ? body.challenge : null;
  const keyId = typeof body.keyId === 'string' ? body.keyId : null;

  const rpc = (name: string, args: Record<string, unknown>) =>
    deps.fetch(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    });

  try {
    let outcome: { result: string; keyId: string | null };
    let challengeOk = true;
    if (deps.verifier.name === 'real' && token !== null) {
      // The challenge is spent whatever the token turns out to be.
      if (challenge === null) {
        challengeOk = false;
      } else {
        const consumed = await rpc('consume_attestation_challenge', {
          p_user_id: userId,
          p_challenge: challenge,
        });
        if (!consumed.ok) {
          console.error('consume_attestation_challenge failed', consumed.status);
          return json({ error: 'attest_failed' }, 500);
        }
        challengeOk = (await consumed.json()) === true;
      }
    }
    if (challengeOk) {
      outcome = await deps.verifier.verify({ platform, token, challenge, keyId });
    } else {
      outcome = { result: 'failed', keyId: null };
    }
    const response = await rpc('record_attestation', {
      p_user_id: userId,
      p_platform: platform,
      p_result: outcome.result,
      p_key_id: outcome.keyId,
    });
    if (response.ok) return json({ result: await response.json() });
    const text = await response.text();
    if (text.includes('attest_limit')) return json({ error: 'attest_limit' }, 429);
    if (text.includes('invalid_attestation')) return json({ error: 'invalid_attestation' }, 400);
    console.error('record_attestation failed', response.status, text);
    return json({ error: 'attest_failed' }, 500);
  } catch (error) {
    console.error('attest-device failed', error instanceof Error ? error.message : 'unknown');
    return json({ error: 'attest_failed' }, 500);
  }
}
