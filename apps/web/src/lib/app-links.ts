import { APP_IDS } from '@finalmeal/core';

/**
 * The identifiers the phone's operating system checks before it opens a `/l/<slug>` link in the app.
 * The bundle ID and package are the real ones (`APP_IDS`). The Apple team ID and the Android signing
 * fingerprints come from the environment at call time (`APPLE_TEAM_ID`, and
 * `ANDROID_SHA256_CERT_FINGERPRINTS` as a comma list); until Phase 8 sets them the placeholders stand in.
 */
const PLACEHOLDER_TEAM_ID = 'TEAMID0000';
const PLACEHOLDER_SHA256 = Array<string>(32).fill('00').join(':');

function appleAppId(): string {
  return `${process.env.APPLE_TEAM_ID?.trim() || PLACEHOLDER_TEAM_ID}.${APP_IDS.iosBundleId}`;
}

function certFingerprints(): string[] {
  const list = (process.env.ANDROID_SHA256_CERT_FINGERPRINTS ?? '')
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean);
  return list.length > 0 ? list : [PLACEHOLDER_SHA256];
}

/** `/.well-known/apple-app-site-association` */
export function appleAppSiteAssociation() {
  return {
    applinks: {
      details: [
        {
          appIDs: [appleAppId()],
          components: [
            // `*` also matches slashes, so keep the preview image (/l/<slug>/preview) on the web.
            { '/': '/l/*/*', exclude: true, comment: 'The preview image stays on the web' },
            { '/': '/l/*', comment: 'Shared lists' },
          ],
        },
      ],
    },
  };
}

/** `/.well-known/assetlinks.json` */
export function assetLinks() {
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: APP_IDS.androidPackage,
        sha256_cert_fingerprints: certFingerprints(),
      },
    },
  ];
}
