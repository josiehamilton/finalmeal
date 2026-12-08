// push-dispatch: delivers queued pushes (public.push_outbox). Called with the service-role key
// by a schedule or `pnpm push:dispatch`. The batch logic is in _shared/push-batch.ts and the
// senders (log, noop, expo) in _shared/push-sender.ts. Talks to the database through PostgREST
// with plain fetch, so it has no imports from the network.
import { runPushBatch } from '../_shared/push-batch.ts';
import { expoReceipts, senderFromEnv } from '../_shared/push-sender.ts';
import { isServiceRequest } from '../_shared/service-auth.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'not_configured' }, 500);
  if (!isServiceRequest(request, serviceKey)) return json({ error: 'unauthorized' }, 401);

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(args),
    });
    if (!response.ok)
      throw new Error(`${name} failed: ${response.status} ${await response.text()}`);
    return response.status === 204 ? null : await response.json();
  };

  try {
    const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN') || undefined;
    const sender = senderFromEnv({
      PUSH_SENDER: Deno.env.get('PUSH_SENDER'),
      EXPO_ACCESS_TOKEN: accessToken,
    });
    const reply = await runPushBatch({
      rpc,
      sender,
      receipts: sender.name === 'expo' ? expoReceipts({ fetch, accessToken }) : undefined,
      // Task 3 swaps this read for a SQL function.
      tokensFor: async (userIds) => {
        const response = await fetch(
          `${url}/rest/v1/push_tokens?select=user_id,expo_token&user_id=in.(${userIds.join(',')})`,
          { headers },
        );
        if (!response.ok) throw new Error(`push_tokens failed: ${response.status}`);
        return (await response.json()) as { user_id: string; expo_token: string }[];
      },
    });
    return json(reply);
  } catch (error) {
    console.error('push-dispatch failed', error);
    return json({ error: 'dispatch_failed' }, 500);
  }
});
