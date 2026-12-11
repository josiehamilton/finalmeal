// Apple App Attest verification (iPhone): checks the attestation object the app made for a
// one-time server challenge, following Apple's "Validating apps that connect to your server".
// No Deno APIs in this file; the packages resolve through supabase/functions/attest-device/deno.json
// in Deno and through node_modules in tests. `reflect-metadata` must load first (tsyringe, a
// dependency of @peculiar/x509, throws without it).
import 'reflect-metadata';
import * as x509 from '@peculiar/x509';
import { decode } from 'cbor-x';
import { APPLE_APP_ATTEST_ROOT_PEM } from './apple-app-attest-root.ts';
import type { AttestationInput, AttestationResult } from './attestation.ts';

const NONCE_OID = '1.2.840.113635.100.8.2';
const APPATTEST_AAGUID = concat(utf8('appattest'), new Uint8Array(7));
const APPATTEST_DEVELOP_AAGUID = utf8('appattestdevelop');

export interface AppAttestOptions {
  teamId: string;
  bundleId: string;
  allowDevelopment: boolean;
  rootPem?: string;
  now?: () => Date;
}

export interface PlatformVerifier {
  verify(input: AttestationInput): Promise<{ result: AttestationResult; keyId: string | null }>;
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function sha256(...parts: Uint8Array[]): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', concat(...parts)));
}

function equal(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const normal = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normal);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function asBytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return null;
}

/** The nonce inside the leaf's extension: DER SEQUENCE { [1] { OCTET STRING } }. */
function readNonce(der: Uint8Array): Uint8Array | null {
  let at = 0;
  const readHeader = (tag: number): number | null => {
    if (der[at] !== tag) return null;
    at += 1;
    let len = der[at++];
    if (len === undefined) return null;
    if (len & 0x80) {
      const n = len & 0x7f;
      if (n < 1 || n > 2) return null;
      len = 0;
      for (let i = 0; i < n; i++) len = (len << 8) | der[at++];
    }
    return len;
  };
  if (readHeader(0x30) === null) return null;
  if (readHeader(0xa1) === null) return null;
  const octets = readHeader(0x04);
  if (octets === null || at + octets !== der.length) return null;
  return der.slice(at, at + octets);
}

async function check(options: AppAttestOptions, input: AttestationInput): Promise<boolean> {
  if (!input.token || !input.challenge || !input.keyId) return false;
  const now = (options.now ?? (() => new Date()))();
  const rootPem = options.rootPem ?? APPLE_APP_ATTEST_ROOT_PEM;
  const keyHash = fromBase64(input.keyId);

  // 1. The object.
  const object = decode(fromBase64(input.token)) as {
    fmt?: unknown;
    attStmt?: { x5c?: unknown; receipt?: unknown };
    authData?: unknown;
  };
  if (object?.fmt !== 'apple-appattest') return false;
  const authData = asBytes(object.authData);
  const x5c = object.attStmt?.x5c;
  if (!authData || !Array.isArray(x5c) || x5c.length < 2) return false;
  const leafBytes = asBytes(x5c[0]);
  const interBytes = asBytes(x5c[1]);
  if (!leafBytes || !interBytes) return false;

  // 2. The chain: leaf <- intermediate <- the pinned root, each valid now.
  const root = new x509.X509Certificate(rootPem);
  const inter = new x509.X509Certificate(new Uint8Array(interBytes));
  const leaf = new x509.X509Certificate(new Uint8Array(leafBytes));
  for (const cert of [leaf, inter, root]) {
    if (now < cert.notBefore || now > cert.notAfter) return false;
  }
  if (!(await leaf.verify({ publicKey: inter, date: now }))) return false;
  if (!(await inter.verify({ publicKey: root, date: now }))) return false;
  const chain = await new x509.X509ChainBuilder({ certificates: [inter, root] }).build(leaf);
  if (chain.length < 3 || !chain[chain.length - 1].equal(root)) return false;

  // 3. The nonce.
  const extension = leaf.getExtension(NONCE_OID);
  if (!extension) return false;
  const nonce = readNonce(new Uint8Array(extension.value));
  if (!nonce) return false;
  const expected = await sha256(authData, await sha256(utf8(input.challenge)));
  if (!equal(nonce, expected)) return false;

  // 4. The key: SHA-256 of the leaf's uncompressed public key is the key id.
  const publicKey = await leaf.publicKey.export();
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey));
  if (!equal(await sha256(raw), keyHash)) return false;

  // 5-8. authData: rpIdHash(32) flags(1) counter(4) aaguid(16) credIdLen(2) credId.
  if (authData.length < 55) return false;
  const rpIdHash = authData.slice(0, 32);
  if (!equal(rpIdHash, await sha256(utf8(`${options.teamId}.${options.bundleId}`)))) return false;
  const counter = new DataView(authData.buffer, authData.byteOffset + 33, 4).getUint32(0);
  if (counter !== 0) return false;
  const aaguid = authData.slice(37, 53);
  const production = equal(aaguid, APPATTEST_AAGUID);
  const development = options.allowDevelopment && equal(aaguid, APPATTEST_DEVELOP_AAGUID);
  if (!production && !development) return false;
  const credLength = new DataView(authData.buffer, authData.byteOffset + 53, 2).getUint16(0);
  if (authData.length < 55 + credLength) return false;
  return equal(authData.slice(55, 55 + credLength), keyHash);
}

export function appAttestVerifier(options: AppAttestOptions): PlatformVerifier {
  return {
    async verify(input) {
      try {
        // The key id was proven equal to the hash of the leaf key, so store its canonical spelling.
        if ((await check(options, input)) && input.keyId) {
          return { result: 'passed', keyId: toBase64(fromBase64(input.keyId)) };
        }
      } catch {
        // Malformed input is a failed check, never an error.
      }
      return { result: 'failed', keyId: null };
    },
  };
}
