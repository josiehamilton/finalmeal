import { describe, expect, it } from 'vitest';
import {
  ANDROID_CERT_SHA256,
  ANDROID_PACKAGE,
  APPLE_APP_ID,
  appleAppSiteAssociation,
  assetLinks,
} from './app-links';

describe('app links', () => {
  it('has placeholder identifiers until Phase 8', () => {
    expect(APPLE_APP_ID).toBe('TEAMID0000.example.finalmeal.app');
    expect(ANDROID_PACKAGE).toBe('example.finalmeal.app');
    expect(ANDROID_CERT_SHA256).toBe(Array(32).fill('00').join(':'));
  });

  it('serves the Apple association for /l/* but not the preview image', () => {
    expect(appleAppSiteAssociation()).toEqual({
      applinks: {
        details: [
          {
            appIDs: [APPLE_APP_ID],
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
    expect(assetLinks()).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: ANDROID_PACKAGE,
          sha256_cert_fingerprints: [ANDROID_CERT_SHA256],
        },
      },
    ]);
  });
});
