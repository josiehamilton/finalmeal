import { describe, expect, it } from 'vitest';
import { deleteMyAccount } from './account';
import type { FinalMealClient } from './client';
import { ApiError } from './errors';

function clientWith(reply: {
  data?: unknown;
  error?: { name: string; message: string; context?: unknown } | null;
}) {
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

describe('deleteMyAccount', () => {
  it('calls delete-account and resolves', async () => {
    const { client, calls } = clientWith({ data: { deleted: true } });
    await expect(deleteMyAccount(client)).resolves.toBeUndefined();
    expect(calls[0]?.name).toBe('delete-account');
    expect(calls[0]?.options).toEqual({ method: 'POST' });
  });

  it('sends the Apple authorization code as the JSON body when given', async () => {
    const { client, calls } = clientWith({ data: { deleted: true } });
    await deleteMyAccount(client, { appleAuthorizationCode: 'apple-code' });
    expect(calls[0]?.options).toEqual({
      method: 'POST',
      body: { appleAuthorizationCode: 'apple-code' },
    });
  });

  it('maps a reauth_required function error', async () => {
    const { client } = clientWith({
      error: {
        name: 'FunctionsHttpError',
        message: 'Edge Function returned a non-2xx status code',
        context: new Response(JSON.stringify({ error: 'reauth_required' }), { status: 403 }),
      },
    });
    await expect(deleteMyAccount(client)).rejects.toBeInstanceOf(ApiError);
    await expect(deleteMyAccount(client)).rejects.toMatchObject({ code: 'reauth_required' });
  });

  it('maps another function error to unknown', async () => {
    const { client } = clientWith({
      error: {
        name: 'FunctionsHttpError',
        message: 'Edge Function returned a non-2xx status code',
        context: new Response(JSON.stringify({ error: 'delete_failed' }), { status: 500 }),
      },
    });
    await expect(deleteMyAccount(client)).rejects.toMatchObject({ code: 'unknown' });
  });

  it('calls a lost network "network"', async () => {
    const { client } = clientWith({
      error: {
        name: 'FunctionsFetchError',
        message: 'Failed to send a request to the Edge Function',
      },
    });
    await expect(deleteMyAccount(client)).rejects.toMatchObject({ code: 'network' });
  });
});
