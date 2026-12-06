import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSharedList } from './shared-list';
import { serverClient } from './supabase-server';

// The real API client against a server that accepts the connection and never answers.
describe('loadSharedList against a backend that hangs', () => {
  let server: net.Server;
  const sockets = new Set<net.Socket>();

  beforeEach(async () => {
    server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('error', () => undefined);
      socket.on('close', () => sockets.delete(socket));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', `http://127.0.0.1:${port}`);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_KEY', 'unused');
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    sockets.forEach((socket) => socket.destroy());
    await new Promise((resolve) => server.close(resolve));
  });

  it('answers unavailable within 3 seconds, never not_found', async () => {
    const started = Date.now();
    const result = await loadSharedList('josies-vancouver', serverClient());
    expect(result).toEqual({ status: 'unavailable' });
    expect(Date.now() - started).toBeLessThan(3000);
  }, 6000);
});
