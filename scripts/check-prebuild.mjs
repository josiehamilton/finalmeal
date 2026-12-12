// Checks that the app config turns into the right native projects, without building them:
// runs `expo prebuild --clean --no-install --platform all` in a temporary copy of apps/mobile and
// asserts the associated domain, the verified Android intent filter, the package, and that nothing
// asks for background location. Run it with `node scripts/check-prebuild.mjs` (CI job `prebuild`).
//
// The copy sits next to apps/mobile (apps/.prebuild-check-<pid>, gitignored) so it resolves the
// hoisted node_modules and `app.config.ts`'s relative imports the same way. `.env*`, node_modules and
// any earlier native folders are left out of the copy, so CI and local runs see the same config.
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'apps/mobile');
const copy = join(root, 'apps', `.prebuild-check-${process.pid}`);

const EXPECTED = { bundle: 'app.finalmeal', pkg: 'app.finalmeal', host: 'finalmeal.app' };

function read(path) {
  assert.ok(existsSync(path), `Expected ${path} to exist after prebuild`);
  return readFileSync(path, 'utf8');
}

function requireFile(dir, predicate, what) {
  const found = existsSync(dir) ? findFile(dir, predicate) : null;
  assert.ok(found, `Expected ${what} under ${dir} after prebuild, found none`);
  return found;
}

function findFile(dir, predicate) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'Pods' || entry.name === 'build') continue;
      const found = findFile(path, predicate);
      if (found) return found;
    } else if (predicate(entry.name)) return path;
  }
  return null;
}

export function checkNative(dir) {
  const entitlements = findFile(join(dir, 'ios'), (n) => n.endsWith('.entitlements'));
  assert.ok(entitlements, 'iOS: no .entitlements file was generated');
  assert.match(
    read(entitlements),
    new RegExp(`applinks:${EXPECTED.host.replace('.', '\\.')}`),
    'iOS: associated domain missing',
  );

  assert.match(
    read(entitlements),
    /com\.apple\.developer\.applesignin/,
    'iOS: Sign in with Apple entitlement missing',
  );

  const plist = read(requireFile(join(dir, 'ios'), (n) => n === 'Info.plist', 'Info.plist'));
  const pbx = read(
    requireFile(join(dir, 'ios'), (n) => n === 'project.pbxproj', 'project.pbxproj'),
  );
  assert.ok(
    pbx.includes(`PRODUCT_BUNDLE_IDENTIFIER = "${EXPECTED.bundle}"`) ||
      pbx.includes(`PRODUCT_BUNDLE_IDENTIFIER = ${EXPECTED.bundle};`),
    'iOS: bundle identifier missing',
  );

  // The privacy manifest: no tracking, and the app-level required-reason API categories declared.
  const privacy = read(
    requireFile(join(dir, 'ios'), (n) => n === 'PrivacyInfo.xcprivacy', 'PrivacyInfo.xcprivacy'),
  );
  assert.match(
    privacy,
    /<key>NSPrivacyTracking<\/key>\s*<false\/>/,
    'iOS: privacy manifest does not declare NSPrivacyTracking false',
  );
  assert.match(
    privacy,
    /NSPrivacyAccessedAPICategoryUserDefaults/,
    'iOS: privacy manifest is missing the UserDefaults category',
  );

  // Google sign-in's reversed client id is registered as a URL scheme only when it is configured.
  const googleScheme = process.env.GOOGLE_IOS_URL_SCHEME;
  if (googleScheme) {
    assert.ok(
      plist.includes(`<string>${googleScheme}</string>`),
      'iOS: Google sign-in URL scheme missing from Info.plist',
    );
  }

  const manifest = read(join(dir, 'android/app/src/main/AndroidManifest.xml'));
  // The verified link filter is one block: every part must be inside it.
  const filters = [
    ...manifest.matchAll(
      /<intent-filter\b[^>]*android:autoVerify="true"[^>]*>[\s\S]*?<\/intent-filter>/g,
    ),
  ];
  assert.equal(
    filters.length,
    1,
    `Android: expected one auto-verified intent filter, found ${filters.length}`,
  );
  const filter = filters[0][0];
  assert.ok(
    filter.includes('android.intent.action.VIEW'),
    'Android: link filter is not a VIEW action',
  );
  assert.ok(filter.includes('android:scheme="https"'), 'Android: link filter is not https');
  assert.ok(filter.includes(`android:host="${EXPECTED.host}"`), 'Android: link host missing');
  assert.ok(filter.includes('android:pathPrefix="/l/"'), 'Android: /l/ path prefix missing');
  const gradle = read(join(dir, 'android/app/build.gradle'));
  assert.ok(
    gradle.includes(`applicationId '${EXPECTED.pkg}'`) ||
      gradle.includes(`applicationId "${EXPECTED.pkg}"`),
    'Android: application id missing',
  );

  // The advertising ID is blocked: either absent, or removed with tools:node="remove".
  const adId = manifest.match(
    /<uses-permission\b[^>]*com\.google\.android\.gms\.permission\.AD_ID[^>]*>/,
  );
  assert.ok(
    adId === null || /tools:node="remove"/.test(adId[0]),
    'Android: the advertising ID permission is not removed',
  );
  // No current location, ever: nothing may ask for it in the background.
  assert.ok(!/ACCESS_BACKGROUND_LOCATION/.test(manifest), 'Android: background location requested');
  assert.ok(!/NSLocationAlways/.test(plist), 'iOS: always-location usage text present');
  assert.ok(!/<string>location<\/string>/.test(plist), 'iOS: location background mode present');
}

/** Folders left behind by an earlier run that was killed. */
function removeStaleCopies() {
  const apps = join(root, 'apps');
  for (const name of readdirSync(apps)) {
    if (name.startsWith('.prebuild-check-'))
      rmSync(join(apps, name), { recursive: true, force: true });
  }
}

function run() {
  removeStaleCopies();
  const cleanUp = () => rmSync(copy, { recursive: true, force: true });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      cleanUp();
      process.exit(1);
    });
  }
  try {
    cpSync(source, copy, {
      recursive: true,
      filter: (src) => {
        const name = basename(src);
        return !(
          name === 'node_modules' ||
          name === 'ios' ||
          name === 'android' ||
          name === '.expo' ||
          name.startsWith('.env')
        );
      },
    });
    const env = { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' };
    // The checks assume a plain development config.
    delete env.APP_VARIANT;
    const result = spawnSync(
      join(root, 'node_modules/.bin/expo'),
      ['prebuild', '--clean', '--no-install', '--platform', 'all'],
      { cwd: copy, env, stdio: 'inherit' },
    );
    if (result.error) throw new Error(`Could not start expo prebuild: ${result.error.message}`);
    assert.equal(result.status, 0, `expo prebuild failed (exit ${result.status})`);
    checkNative(copy);
    console.log('Prebuild check passed.');
  } finally {
    cleanUp();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    run();
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
