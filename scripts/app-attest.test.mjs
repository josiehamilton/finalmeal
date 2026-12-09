// Tests for supabase/functions/_shared/app-attest.ts. The test builds its own root, intermediate
// and leaf (P-256) and an App Attest object around them, and passes its own root as `rootPem`.
// Run with: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import 'reflect-metadata';
import * as x509 from '@peculiar/x509';
import { encode } from 'cbor-x';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { appAttestVerifier } = await import(
  pathToFileURL(join(root, 'supabase/functions/_shared/app-attest.ts')).href
);

const TEAM = 'ABCDE12345';
const BUNDLE = 'app.finalmeal.test';
const CHALLENGE = 'challenge-from-the-server';
const NONCE_OID = '1.2.840.113635.100.8.2';
const ecdsa = { name: 'ECDSA', namedCurve: 'P-256' };
const sign = { name: 'ECDSA', hash: 'SHA-256' };
const sha = (...parts) => {
  const h = createHash('sha256');
  for (const p of parts) h.update(p);
  return h.digest();
};
const NOW = new Date('2026-12-08T12:00:00Z');
const day = 86_400_000;

async function makeCa(name, issuer, { curve = 'P-256', hash = 'SHA-256', notAfter } = {}) {
  const keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: curve }, true, [
    'sign',
    'verify',
  ]);
  const cert = await x509.X509CertificateGenerator.create({
    serialNumber: '01',
    subject: `CN=${name}`,
    issuer: issuer ? issuer.cert.subject : `CN=${name}`,
    notBefore: new Date(NOW.getTime() - 30 * day),
    notAfter: notAfter ?? new Date(NOW.getTime() + 30 * day),
    signingAlgorithm: { name: 'ECDSA', hash },
    publicKey: keys.publicKey,
    signingKey: issuer ? issuer.keys.privateKey : keys.privateKey,
    extensions: [new x509.BasicConstraintsExtension(true, undefined, true)],
  });
  return { keys, cert };
}

// DER: SEQUENCE { [1] { OCTET STRING nonce } }
const nonceExtensionValue = (nonce) =>
  Buffer.concat([Buffer.from([0x30, 0x24, 0xa1, 0x22, 0x04, 0x20]), nonce]);

function authDataFor({
  teamId = TEAM,
  bundleId = BUNDLE,
  count = 0,
  aaguid = Buffer.concat([Buffer.from('appattest'), Buffer.alloc(7)]),
  credId,
}) {
  const counter = Buffer.alloc(4);
  counter.writeUInt32BE(count);
  const len = Buffer.alloc(2);
  len.writeUInt16BE(credId.length);
  return Buffer.concat([
    sha(Buffer.from(`${teamId}.${bundleId}`)),
    Buffer.from([0x40]),
    counter,
    aaguid,
    len,
    credId,
    Buffer.from([0xa5, 0x01, 0x02]), // a stub COSE key; the verifier does not read it
  ]);
}

let ca;
let inter;
async function makeAttestation(opts = {}) {
  const leafKeys = await webcrypto.subtle.generateKey(ecdsa, true, ['sign', 'verify']);
  const raw = Buffer.from(await webcrypto.subtle.exportKey('raw', leafKeys.publicKey));
  const keyHash = sha(raw);
  const credId = opts.credId ?? keyHash;
  const authData = opts.authData ?? authDataFor({ ...opts, credId });
  const nonce = opts.nonce ?? sha(authData, sha(Buffer.from(opts.challengeForNonce ?? CHALLENGE)));
  const leaf = await x509.X509CertificateGenerator.create({
    serialNumber: '02',
    subject: 'CN=leaf',
    issuer: (opts.inter ?? inter).cert.subject,
    notBefore: opts.leafNotBefore ?? new Date(NOW.getTime() - day),
    notAfter: opts.leafNotAfter ?? new Date(NOW.getTime() + day),
    signingAlgorithm: { name: 'ECDSA', hash: opts.leafHash ?? 'SHA-256' },
    publicKey: leafKeys.publicKey,
    signingKey: (opts.signWith ?? opts.inter ?? inter).keys.privateKey,
    extensions: [new x509.Extension(NONCE_OID, false, nonceExtensionValue(nonce))],
  });
  const x5c = opts.x5c ?? [
    Buffer.from(leaf.rawData),
    Buffer.from((opts.inter ?? inter).cert.rawData),
  ];
  const object = {
    fmt: opts.fmt ?? 'apple-appattest',
    attStmt: { x5c, receipt: Buffer.from('receipt') },
    authData,
  };
  return {
    token: Buffer.from(encode(object)).toString('base64'),
    keyId: opts.keyId ?? keyHash.toString('base64'),
  };
}

const rootPem = () => ca.cert.toString('pem');
const verifier = (extra = {}) =>
  appAttestVerifier({
    teamId: TEAM,
    bundleId: BUNDLE,
    allowDevelopment: false,
    rootPem: rootPem(),
    now: () => NOW,
    ...extra,
  });
const run = (v, att, challenge = CHALLENGE) =>
  v.verify({ platform: 'ios', token: att.token, challenge, keyId: att.keyId });

before(async () => {
  ca = await makeCa('Test Root');
  inter = await makeCa('Test Intermediate', ca);
});

describe('appAttestVerifier', () => {
  test('a correct attestation passes and returns the key id', async () => {
    const att = await makeAttestation();
    const out = await run(verifier(), att);
    assert.deepEqual(out, { result: 'passed', keyId: att.keyId });
  });

  test('rule 1: wrong format, or not CBOR at all', async () => {
    assert.equal(
      (await run(verifier(), await makeAttestation({ fmt: 'packed' }))).result,
      'failed',
    );
    const att = await makeAttestation();
    assert.equal(
      (await run(verifier(), { ...att, token: Buffer.from('not cbor').toString('base64') })).result,
      'failed',
    );
  });

  test('rule 2: a chain that does not lead to the pinned root fails', async () => {
    const att = await makeAttestation();
    const other = await makeCa('Other Root');
    assert.equal(
      (await run(verifier({ rootPem: other.cert.toString('pem') }), att)).result,
      'failed',
    );
  });

  test('rule 2: a certificate list that is too short fails', async () => {
    const att = await makeAttestation({ x5c: [] });
    assert.equal((await run(verifier(), att)).result, 'failed');
  });

  test('rule 2: an expired leaf fails (fake now)', async () => {
    const att = await makeAttestation();
    const later = verifier({ now: () => new Date(NOW.getTime() + 3 * day) });
    assert.equal((await run(later, att)).result, 'failed');
    const early = verifier({ now: () => new Date(NOW.getTime() - 3 * day) });
    assert.equal((await run(early, att)).result, 'failed');
  });

  test('rule 3: a different challenge fails (a replay)', async () => {
    const att = await makeAttestation();
    assert.equal((await run(verifier(), att, 'some-other-challenge')).result, 'failed');
  });

  test('rule 3: a nonce built over a different challenge fails', async () => {
    const att = await makeAttestation({ challengeForNonce: 'something else' });
    assert.equal((await run(verifier(), att)).result, 'failed');
  });

  test('rule 4: a key id that is not the hash of the leaf key fails (rule 8 still satisfied)', async () => {
    const other = Buffer.alloc(32, 7);
    const att = await makeAttestation({ credId: other, keyId: other.toString('base64') });
    assert.equal((await run(verifier(), att)).result, 'failed');
  });

  test('rule 5: another app (team or bundle) fails', async () => {
    assert.equal(
      (await run(verifier(), await makeAttestation({ bundleId: 'app.other' }))).result,
      'failed',
    );
    assert.equal(
      (await run(verifier(), await makeAttestation({ teamId: 'ZZZZZ99999' }))).result,
      'failed',
    );
  });

  test('rule 6: a non-zero sign count fails', async () => {
    assert.equal((await run(verifier(), await makeAttestation({ count: 1 }))).result, 'failed');
  });

  test('rule 7: an unknown aaguid fails; develop passes only when allowed', async () => {
    const bad = Buffer.concat([Buffer.from('appattesX'), Buffer.alloc(7)]);
    assert.equal((await run(verifier(), await makeAttestation({ aaguid: bad }))).result, 'failed');
    const develop = Buffer.from('appattestdevelop');
    const att = await makeAttestation({ aaguid: develop });
    assert.equal((await run(verifier(), att)).result, 'failed');
    assert.equal((await run(verifier({ allowDevelopment: true }), att)).result, 'passed');
  });

  test('rule 8: a credential id that is not the key hash fails', async () => {
    const att = await makeAttestation({ credId: Buffer.alloc(32, 9) });
    assert.equal((await run(verifier(), att)).result, 'failed');
  });

  test('the stored key id is canonical standard base64, even if sent as base64url', async () => {
    let att;
    for (let i = 0; i < 50; i++) {
      att = await makeAttestation();
      if (/[+/]/.test(att.keyId)) break;
    }
    const url = att.keyId.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const out = await run(verifier(), { ...att, keyId: url });
    assert.equal(out.result, 'passed');
    assert.equal(out.keyId, att.keyId);
  });

  test("a leaf signed by a rogue key under the intermediate's name fails", async () => {
    const rogue = await makeCa('Rogue');
    const att = await makeAttestation({ signWith: rogue });
    assert.equal((await run(verifier(), att)).result, 'failed');
  });

  test('an expired intermediate fails', async () => {
    const old = await makeCa('Old Intermediate', ca, { notAfter: new Date(NOW.getTime() - day) });
    const att = await makeAttestation({ inter: old });
    assert.equal((await run(verifier(), att)).result, 'failed');
  });

  test("a P-384 / SHA-384 root and intermediate (like Apple's) with a valid leaf passes", async () => {
    const root384 = await makeCa('Root 384', null, { curve: 'P-384', hash: 'SHA-384' });
    const inter384 = await makeCa('Inter 384', root384, { curve: 'P-384', hash: 'SHA-384' });
    const att = await makeAttestation({ inter: inter384, leafHash: 'SHA-384' });
    const out = await run(verifier({ rootPem: root384.cert.toString('pem') }), att);
    assert.equal(out.result, 'passed');
  });

  test("Apple's real shape: a P-384 intermediate signing a SHA-256 P-256 leaf passes", async () => {
    // Apple's leaf is a P-256 key signed with ecdsa-with-SHA256 by a P-384 intermediate that is itself
    // signed with SHA-384 by the P-384 root.
    const root384 = await makeCa('Root 384', null, { curve: 'P-384', hash: 'SHA-384' });
    const inter384 = await makeCa('Inter 384', root384, { curve: 'P-384', hash: 'SHA-384' });
    const att = await makeAttestation({ inter: inter384, leafHash: 'SHA-256' });
    const out = await run(verifier({ rootPem: root384.cert.toString('pem') }), att);
    assert.equal(out.result, 'passed');
    // And a leaf signed by some other P-384 key still fails.
    const rogue = await makeCa('Rogue 384', null, { curve: 'P-384', hash: 'SHA-384' });
    const bad = await makeAttestation({ inter: inter384, signWith: rogue, leafHash: 'SHA-256' });
    assert.equal(
      (await run(verifier({ rootPem: root384.cert.toString('pem') }), bad)).result,
      'failed',
    );
  });

  test('malformed input fails and never throws', async () => {
    const v = verifier();
    for (const token of [
      '',
      '!!!not base64!!!',
      'AAAA',
      Buffer.from(encode({ fmt: 'apple-appattest' })).toString('base64'),
    ]) {
      const out = await v.verify({ platform: 'ios', token, challenge: CHALLENGE, keyId: 'AAAA' });
      assert.equal(out.result, 'failed');
    }
    assert.equal(
      (await v.verify({ platform: 'ios', token: null, challenge: null, keyId: null })).result,
      'failed',
    );
    const att = await makeAttestation();
    assert.equal(
      (await v.verify({ platform: 'ios', token: att.token, challenge: null, keyId: att.keyId }))
        .result,
      'failed',
    );
    assert.equal(
      (await v.verify({ platform: 'ios', token: att.token, challenge: CHALLENGE, keyId: null }))
        .result,
      'failed',
    );
  });
});
