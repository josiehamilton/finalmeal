import { afterEach, describe, expect, it, vi } from 'vitest';
import { appleAppSiteAssociation, assetLinks } from './app-links';

const PLACEHOLDER_SHA = Array(32).fill('00').join(':');

afterEach(() => vi.unstubAllEnvs());

describe('app links', () => {
  it('uses the placeholders when nothing is set', () => {
    vi.stubEnv('APPLE_TEAM_ID', '');
    vi.stubEnv('ANDROID_SHA256_CERT_FINGERPRINTS', '');
    expect(appleAppSiteAssociation().applinks.details[0].appIDs).toEqual([
      'TEAMID0000.app.finalmeal',
    ]);
    expect(assetLinks()[0].target).toEqual({
      namespace: 'android_app',
      package_name: 'app.finalmeal',
      sha256_cert_fingerprints: [PLACEHOLDER_SHA],
    });
  });

  it('uses the team id and fingerprints from the environment, read at call time', () => {
    vi.stubEnv('APPLE_TEAM_ID', 'ABCDE12345');
    vi.stubEnv('ANDROID_SHA256_CERT_FINGERPRINTS', 'AA:BB, CC:DD ,');
    expect(appleAppSiteAssociation().applinks.details[0].appIDs).toEqual([
      'ABCDE12345.app.finalmeal',
    ]);
    expect(assetLinks()[0].target.sha256_cert_fingerprints).toEqual(['AA:BB', 'CC:DD']);
  });

  it('serves the Apple association for /l/* but not the preview image', () => {
    vi.stubEnv('APPLE_TEAM_ID', '');
    expect(appleAppSiteAssociation()).toEqual({
      applinks: {
        details: [
          {
            appIDs: ['TEAMID0000.app.finalmeal'],
            components: [
              { '/': '/l/*/*', exclude: true, comment: 'The preview image stays on the web' },
              { '/': '/l/*', comment: 'Shared lists' },
            ],
          },
        ],
      },
    });
  });

  it('serves the Android asset links', () => {
    vi.stubEnv('ANDROID_SHA256_CERT_FINGERPRINTS', '');
    expect(assetLinks()).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'app.finalmeal',
          sha256_cert_fingerprints: [PLACEHOLDER_SHA],
        },
      },
    ]);
  });
});
