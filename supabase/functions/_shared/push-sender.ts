// Push senders for the push-dispatch Edge Function. No Deno APIs in this file, so it can be
// imported and tested anywhere. `log` and `noop` deliver nothing; `expo` sends through Expo's push
// service and `expoReceipts` reads Expo's receipts later. Tokens are never logged in full.

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

export type SendResult =
  { ok: true; ticketId: string | null } | { ok: false; transient: boolean; tokenGone: boolean };

export interface PushSender {
  name: string;
  /** One result per message, in the same order and length. */
  send(messages: PushMessage[]): Promise<SendResult[]>;
}

const EXPO_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
const SEND_CHUNK = 100;
const RECEIPT_CHUNK = 1000;
const TIMEOUT_MS = 10_000;

const TRANSIENT: SendResult = { ok: false, transient: true, tokenGone: false };

/** Writes one line per message to the function's log (last 6 token characters only). */
export const logSender: PushSender = {
  name: 'log',
  async send(messages) {
    for (const message of messages) {
      console.log(`[push:log] …${message.to.slice(-6)} ${message.title}: ${message.body}`);
    }
    return messages.map(() => ({ ok: true, ticketId: null }));
  },
};

/** Sends nothing and reports every message as sent (for switching delivery off). */
export const noopSender: PushSender = {
  name: 'noop',
  async send(messages) {
    return messages.map(() => ({ ok: true, ticketId: null }));
  },
};

interface ExpoDeps {
  fetch: typeof fetch;
  accessToken?: string;
}

const expoHeaders = (accessToken?: string): Record<string, string> => ({
  Accept: 'application/json',
  'Content-Type': 'application/json',
  ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
});

const chunks = <T>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

interface ExpoStatus {
  status?: string;
  id?: string;
  details?: { error?: string };
}

/** Sends through Expo's push service in chunks of 100. Never logs tokens. */
export function expoSender(deps: ExpoDeps): PushSender {
  return {
    name: 'expo',
    async send(messages) {
      const results: SendResult[] = [];
      for (const chunk of chunks(messages, SEND_CHUNK)) {
        results.push(...(await sendChunk(chunk)));
      }
      return results;
    },
  };

  async function sendChunk(chunk: PushMessage[]): Promise<SendResult[]> {
    const permanent = (): SendResult[] =>
      chunk.map(() => ({ ok: false, transient: false, tokenGone: false }));
    let response: Response;
    try {
      response = await deps.fetch(EXPO_SEND_URL, {
        method: 'POST',
        headers: expoHeaders(deps.accessToken),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: JSON.stringify(
          chunk.map((m) => ({
            to: m.to,
            title: m.title,
            body: m.body,
            data: m.data,
            sound: 'default',
            channelId: 'default',
          })),
        ),
      });
    } catch {
      // Network error or timeout: nothing was seen to be accepted, so we retry. A timeout can
      // (rarely) duplicate a push, because Expo may have accepted the request before we gave up.
      return chunk.map(() => TRANSIENT);
    }
    if (response.status === 429 || response.status >= 500) return chunk.map(() => TRANSIENT);
    if (!response.ok) {
      console.error(
        response.status === 401 || response.status === 403
          ? `[push:expo] send refused: ${response.status} (check EXPO_ACCESS_TOKEN)`
          : `[push:expo] send refused: ${response.status}`,
      );
      // A refused access token (EXPO_ACCESS_TOKEN) fails every message the same way, so do not
      // re-send them one at a time: the whole chunk is permanent.
      if (response.status === 401 || response.status === 403) return permanent();
      // A refusal of the whole request may come from one message (such as a token Expo rejects as
      // malformed). Send them one at a time so the others are not lost with it; a lone message
      // that is refused is permanent.
      if (chunk.length > 1) {
        const results: SendResult[] = [];
        for (const message of chunk) results.push(...(await sendChunk([message])));
        return results;
      }
      return permanent();
    }
    // Expo answered 2xx, so it may have accepted the messages: an unusable body is never retried,
    // because a retry could deliver the same push twice.
    let data: ExpoStatus[] | undefined;
    try {
      data = ((await response.json()) as { data?: ExpoStatus[] }).data;
    } catch {
      data = undefined;
    }
    if (!Array.isArray(data) || data.length !== chunk.length) {
      console.error('[push:expo] unexpected send reply');
      return permanent();
    }
    return data.map((item): SendResult => {
      if (item.status === 'ok') return { ok: true, ticketId: item.id ?? null };
      return {
        ok: false,
        transient: false,
        tokenGone: item.details?.error === 'DeviceNotRegistered',
      };
    });
  }
}

export interface PushReceipts {
  check(ticketIds: string[]): Promise<Record<string, 'ok' | 'gone' | 'error'>>;
}

/** Reads Expo's receipts in chunks of 1000. A ticket with no receipt yet is not returned. */
export function expoReceipts(deps: ExpoDeps): PushReceipts {
  return {
    async check(ticketIds) {
      const out: Record<string, 'ok' | 'gone' | 'error'> = {};
      for (const ids of chunks(ticketIds, RECEIPT_CHUNK)) {
        try {
          const response = await deps.fetch(EXPO_RECEIPTS_URL, {
            method: 'POST',
            headers: expoHeaders(deps.accessToken),
            signal: AbortSignal.timeout(TIMEOUT_MS),
            body: JSON.stringify({ ids }),
          });
          if (!response.ok) continue;
          const body = (await response.json()) as { data?: Record<string, ExpoStatus> };
          for (const [id, receipt] of Object.entries(body.data ?? {})) {
            if (receipt.status === 'ok') out[id] = 'ok';
            else out[id] = receipt.details?.error === 'DeviceNotRegistered' ? 'gone' : 'error';
          }
        } catch {
          // These tickets have no answer this time; they were claimed, so they are not retried.
        }
      }
      return out;
    },
  };
}

let warnedAboutUnknown = false;

/**
 * Picks a sender from the PUSH_SENDER secret: `log` (also the default), `noop`, `expo` (with the
 * optional EXPO_ACCESS_TOKEN). Unknown values fall back to `log`, with a one-time warning.
 */
export function senderFromEnv(
  env: { PUSH_SENDER?: string; EXPO_ACCESS_TOKEN?: string },
  fetchImpl: typeof fetch = fetch,
): PushSender {
  const name = (env.PUSH_SENDER ?? '').trim().toLowerCase();
  if (name === 'noop') return noopSender;
  if (name === '' || name === 'log') return logSender;
  if (name === 'expo') {
    return expoSender({ fetch: fetchImpl, accessToken: env.EXPO_ACCESS_TOKEN || undefined });
  }
  if (!warnedAboutUnknown) {
    warnedAboutUnknown = true;
    console.warn('Unknown PUSH_SENDER; using log');
  }
  return logSender;
}
