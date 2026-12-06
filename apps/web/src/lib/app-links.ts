/**
 * The identifiers the phone's operating system checks before it opens a `/l/<slug>` link in the app.
 * Placeholders until Phase 8 (real app IDs and signing keys); set the env values then, or change the
 * defaults here. This is the one place they live.
 */
export const APPLE_APP_ID = process.env.APPLE_APP_ID ?? 'TEAMID0000.example.finalmeal.app';
export const ANDROID_PACKAGE = process.env.ANDROID_PACKAGE ?? 'example.finalmeal.app';
export const ANDROID_CERT_SHA256 =
  process.env.ANDROID_CERT_SHA256 ?? Array<string>(32).fill('00').join(':');

/** `/.well-known/apple-app-site-association` */
export function appleAppSiteAssociation() {
  return {
    applinks: {
      details: [
        {
          appIDs: [APPLE_APP_ID],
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
        package_name: ANDROID_PACKAGE,
        sha256_cert_fingerprints: [ANDROID_CERT_SHA256],
      },
    },
  ];
}
