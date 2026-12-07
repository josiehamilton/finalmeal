import { describe, expect, it } from 'vitest';
import { ApiError } from './errors';
import type { FinalMealClient } from './client';
import { attestDevice } from './trust';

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
