import { createHash, randomBytes } from 'node:crypto';

// Jest stand-in for the native module, backed by Node's crypto so digests are the real thing.
export const CryptoDigestAlgorithm = { SHA256: 'SHA-256' } as const;
export const CryptoEncoding = { HEX: 'hex' } as const;
export const getRandomBytes = jest.fn((count: number) => new Uint8Array(randomBytes(count)));
export const digestStringAsync = jest.fn((_algorithm: string, data: string) =>
  Promise.resolve(createHash('sha256').update(data).digest('hex')),
);
