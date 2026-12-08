import { describe, expect, it } from 'vitest';
import { ApiError } from './errors';
import type { FinalMealClient } from './client';
import { attestDevice, getAttestationChallenge } from './trust';

function clientWith(reply: { data?: unknown; error?: { name: string; message: string } | null }) {
  const calls: { name: string; options: unknown }[] = [];
  const client = {
    functions: {
      invoke: (name: string, options: unknown) => {
        calls.push({ name, options });
        return Promise.resolve({ data: reply.data ?? null, error: reply.error ?? null });
      },
    },
  } as unknown as FinalMealClient;
  return { client, calls };
}

describe('attestDevice', () => {
  it('sends the platform and token and returns the result', async () => {
    const { client, calls } = clientWith({ data: { result: 'passed' } });
    expect(await attestDevice(client, 'ios', 'abc')).toBe('passed');
    expect(calls[0]).toEqual({
      name: 'attest-device',
      options: { body: { platform: 'ios', token: 'abc' } },
    });
  });

  it('sends a null token when none is given', async () => {
    const { client, calls } = clientWith({ data: { result: 'unsupported' } });
    expect(await attestDevice(client, 'android')).toBe('unsupported');
    expect(calls[0]?.options).toEqual({ body: { platform: 'android', token: null } });
  });

  it('maps a function error to an ApiError', async () => {
    const { client } = clientWith({
      error: {
        name: 'FunctionsHttpError',
        message: 'Edge Function returned a non-2xx status code',
      },
    });
    await expect(attestDevice(client, 'ios')).rejects.toBeInstanceOf(ApiError);
    await expect(attestDevice(client, 'ios')).rejects.toMatchObject({ code: 'unknown' });
  });

  it('calls a lost network "network"', async () => {
    const { client } = clientWith({
      error: {
        name: 'FunctionsFetchError',
        message: 'Failed to send a request to the Edge Function',
      },
    });
    await expect(attestDevice(client, 'ios')).rejects.toMatchObject({ code: 'network' });
  });

  it('treats an answer without a result as unknown', async () => {
    const { client } = clientWith({ data: {} });
    await expect(attestDevice(client, 'ios')).rejects.toMatchObject({ code: 'unknown' });
  });
});

describe('attestDevice with a challenge', () => {
  it('adds the challenge and key id to the body', async () => {
    const { client, calls } = clientWith({ data: { result: 'passed' } });
    expect(await attestDevice(client, 'ios', 'abc', { challenge: 'chal', keyId: 'key' })).toBe(
      'passed',
    );
    expect(calls[0]?.options).toEqual({
      body: { platform: 'ios', token: 'abc', challenge: 'chal', keyId: 'key' },
    });
  });

  it('sends a null key id when none is given (Android)', async () => {
    const { client, calls } = clientWith({ data: { result: 'passed' } });
    await attestDevice(client, 'android', 'abc', { challenge: 'chal' });
    expect(calls[0]?.options).toEqual({
      body: { platform: 'android', token: 'abc', challenge: 'chal', keyId: null },
    });
  });
});

function rpcClient(reply: { data?: unknown; error?: { message: string; code?: string } | null }) {
  const seen: { fn: string; args: unknown; retried: boolean | null }[] = [];
  const client = {
    rpc: (fn: string, args: unknown) => {
      const entry = { fn, args, retried: null as boolean | null };
      seen.push(entry);
      const result = { data: reply.data ?? null, error: reply.error ?? null };
      return {
        retry: (value: boolean) => {
          entry.retried = value;
          return Promise.resolve(result);
        },
      };
    },
  } as unknown as FinalMealClient;
  return { client, seen };
}

describe('getAttestationChallenge', () => {
  it('asks the database for a challenge, without retrying', async () => {
    const { client, seen } = rpcClient({ data: 'abcDEF_-0123456789abcDEF_-0123456789abcdefg' });
    expect(await getAttestationChallenge(client)).toBe(
      'abcDEF_-0123456789abcDEF_-0123456789abcdefg',
    );
    expect(seen[0]).toEqual({ fn: 'issue_attestation_challenge', args: undefined, retried: false });
  });

  it('maps a database error to an ApiError', async () => {
    const { client } = rpcClient({ error: { message: 'attest_limit', code: 'P0001' } });
    await expect(getAttestationChallenge(client)).rejects.toBeInstanceOf(ApiError);
  });

  it('refuses an answer that is not a challenge', async () => {
    const { client } = rpcClient({ data: null });
    await expect(getAttestationChallenge(client)).rejects.toMatchObject({ code: 'unknown' });
  });
});
