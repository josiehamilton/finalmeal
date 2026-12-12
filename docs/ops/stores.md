# Developer accounts and stores (Phase 8 Part B)

This is the runbook for the Apple and Google side of going live: the accounts, the app IDs, the keys and the store forms. Claude does the technical steps with Josie at the console; Josie does anything that needs her identity, a payment or a two-factor prompt. Related runbooks: [`eas.md`](./eas.md) (builds and submission), [`vercel.md`](./vercel.md) (the web and the app-link files), [`supabase.md`](./supabase.md) (the backend and its secrets) and [`sentry.md`](./sentry.md) (crash reports). The store text itself is drafted in [`../store/listing-draft.md`](../store/listing-draft.md).

**Never secrets.** This page records names, IDs and where things go. A key, token, password or `.p8` / `.json` key file is never written here, pasted into chat or committed. Keys go straight into the service that needs them (EAS credentials, Supabase secrets, the Vercel project) or a file outside git.

**Consoles change.** Menu paths below are the stable ones as of writing; the console may word or place things differently. Where a detail may have moved, it says "check the current console", and a store limit I could not be sure of is marked "(confirm in the console)".

**Decisions already made** (`docs/needs-from-josie.md`, table "Phase 8 decisions"): app ID `app.finalmeal` for both the iPhone bundle ID and the Android package (P8-1, permanent once a build is uploaded); enrol as an individual (P8-2); internal testing only (P8-3); sign-in is Apple, Google and email on iPhone and web, Google and email on Android (P8-6).

## Before you start

Josie needs:

- An Apple ID with two-factor authentication on, a payment card for the Program's US$99 a year, and her legal name and address as they should show as the seller (Decision P8-2). Enrolment can take a few days, so start it first.
- A Google account for the Play Console (one-time US$25 fee), with two-step verification on. A new personal Play account may be asked to verify identity (ID, phone, address); check the current console.
- The same Google account (or another she controls) for Google Cloud, which is free to start.
- The Expo account from `docs/needs-from-josie.md` row 7 (see [`eas.md`](./eas.md)).
- The domain `finalmeal.app` live on Cloudflare, and the sender `signin@finalmeal.app` through Resend with SPF and DKIM passing (needs rows 8 and 9f). That comes from Task 15 and [`supabase.md`](./supabase.md).

## Values to record here

Fill these in as they appear. None is a secret.

| Value                                                                | Where it comes from                                                      | Value |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----- |
| Apple Team ID (`APPLE_TEAM_ID`)                                      | Apple Developer account, Membership details                              |       |
| iPhone bundle ID                                                     | `app.finalmeal`                                                          |       |
| Services ID (web Sign in with Apple)                                 | Step A5                                                                  |       |
| Apple Sign in key ID (not the key)                                   | Step A5                                                                  |       |
| App Store Connect app ID                                             | App Store Connect, App Information (Apple ID number)                     |       |
| Android package                                                      | `app.finalmeal`                                                          |       |
| Google Cloud project name and ID                                     | Google Cloud console                                                     |       |
| Google Cloud project number (`PLAY_CLOUD_PROJECT_NUMBER`)            | Google Cloud console, project dashboard                                  |       |
| Google web client ID (`GOOGLE_WEB_CLIENT_ID`)                        | Step G5                                                                  |       |
| Google iOS client ID (`GOOGLE_IOS_CLIENT_ID`)                        | Step G5                                                                  |       |
| Google iOS URL scheme (`GOOGLE_IOS_URL_SCHEME`)                      | Step G5 (the reversed client ID, `com.googleusercontent.apps.<…>`, as the console shows it)                            |       |
| Google Android client ID                                             | Step G5                                                                  |       |
| Upload-key SHA-256 and SHA-1                                         | Step G6, from `pnpm dlx eas-cli@latest credentials`                                          |       |
| App-signing-key SHA-256 and SHA-1                                    | Step G6, Play Console, App integrity                                     |       |
| `ANDROID_SHA256_CERT_FINGERPRINTS` (comma list of the SHA-256 above) | Step G6                                                                  |       |
| Play Integrity service account email                                 | Step G4                                                                  |       |
| Date the Apple Sign in secret expires                                | Step A5 (Apple's secret lasts at most 6 months)                          |       |

## Apple

1. **A1. Enrol (Josie).** Go to developer.apple.com, Account, Enroll, and choose **Individual** (Decision P8-2). Pay, then wait for the confirmation email. A company account would need a D-U-N-S number and can take up to two weeks; Apple can convert later. Once enrolled, note the Team ID (Membership details). `APPLE_TEAM_ID` is also a Supabase secret (with `IOS_BUNDLE_ID` and `ANDROID_PACKAGE`) for the App Attest check; `ATTESTATION_VERIFIER` stays `none` until Task 18 (see [`supabase.md`](./supabase.md) step 9).
2. **A2. Register the App ID (Claude, with Josie signed in).** Certificates, Identifiers & Profiles, Identifiers, add an **App ID**, type App, bundle ID `app.finalmeal` (Explicit). Turn on these capabilities: **Sign in with Apple** (enable as a primary App ID), **App Attest**, **Associated Domains** and **Push Notifications**. Save. If Josie lets EAS manage signing (see [`eas.md`](./eas.md)), EAS can register the App ID and capabilities itself the first time you build; either way the four must end up on it. Check the current console for where App Attest sits in the list.
3. **A3. The push key (Claude, with Josie).** Do this through EAS, not by hand: in `apps/mobile`, `pnpm dlx eas-cli@latest credentials`, platform iOS, production profile, then the push notifications option to set up or generate an APNs key. Sign in with Josie's Apple ID when asked (she approves the two-factor prompt). The key stays in EAS; nothing is downloaded or committed. If EAS cannot create it, create one under Keys in the Apple Developer account with Apple Push Notifications service ticked, download the `.p8` once, keep it outside git and upload it through `pnpm dlx eas-cli@latest credentials`.
4. **A4. Associated Domains for links (Claude).** Nothing to set at Apple beyond the capability. The app already asks for `applinks:finalmeal.app`; the file Apple fetches is served by the web app (see [`vercel.md`](./vercel.md), the AASA check) and needs `APPLE_TEAM_ID` there (also set as a Supabase secret; see A1).
5. **A5. Web Sign in with Apple (Claude, with Josie).** Identifiers, add a **Services ID** (for example `app.finalmeal.web`), turn on Sign in with Apple, Configure: primary App ID `app.finalmeal`, domain `<project-ref>.supabase.co`, return URL `https://<project-ref>.supabase.co/auth/v1/callback` (Supabase's Apple provider page shows the exact URL). Then Keys, add a key with **Sign in with Apple** ticked and note its Key ID; download the `.p8` once and keep it outside git. Build the client secret from that key with the Team ID, Services ID and Key ID; Claude generates it locally and puts it into `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET` without printing it. The same key also revokes a person's Apple sign-in when they delete their account: Claude sets its ID as `APPLE_SIGN_IN_KEY_ID` and its `.p8` contents as `APPLE_SIGN_IN_PRIVATE_KEY` (with `APPLE_TEAM_ID`), using `supabase secrets set --env-file` from a file outside git and never printing it. Unlike the web secret, this one needs no 6-month renewal, because `delete-account` signs a fresh 5-minute secret for each request (see the Sign in with Apple section of [`supabase.md`](./supabase.md)). **Apple's secret expires after at most 6 months** (confirm in the console), so record the date above and set a calendar reminder to make a new one. In the Supabase Apple provider, the client IDs are `app.finalmeal` plus the Services ID. Set `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID` to the same list (read by `config.toml` on `supabase config push`). **Warning:** `enabled` is not env-driven (an unset variable breaks `supabase start`), so a plain `supabase config push` turns Apple off. Always push with `pnpm config:push -- --project-ref <ref>`; see `docs/ops/supabase.md` step 10 and `docs/known-gaps.md`.
6. **A6. Private-relay email (Josie, needs row 9f).** Certificates, Identifiers & Profiles, More, **Configure Sign in with Apple for Email Communication**: register the domain `finalmeal.app` and the sender `signin@finalmeal.app` (Resend; its SPF and DKIM must already pass, so Claude lists the records first). Without this, people who hide their email never get a sign-in or deletion code. Do it before App Store submission. It is not needed for TestFlight, but do it now so it is not forgotten.
7. **A7. App Store Connect app record (Josie, with Claude).** appstoreconnect.apple.com, Apps, New App: platform iOS, name `Final Meal` (the name must be free; check the current console if taken), primary language English (Canada or U.S., her choice), bundle ID `app.finalmeal`, and a SKU (any private text, for example `finalmeal-ios`). Copy the app's Apple ID number into the table above.
8. **A8. TestFlight internal testers (Josie, Decision P8-3).** Users and Access, add each tester with an Apple ID email (role App Manager or Developer, or whichever role the console allows for internal testing). Then TestFlight, Internal Testing, add a group and add them. Up to 100 internal testers; no Apple review for internal builds. The testers appear after the first build is uploaded (see [`eas.md`](./eas.md)).

### How we check Apple

- The App ID `app.finalmeal` shows all four capabilities ticked.
- `pnpm dlx eas-cli@latest credentials` (iOS, production) lists a distribution certificate, a provisioning profile and a push key.
- After the first build is uploaded, the build appears in TestFlight and an internal tester can install it.
- On a Supabase project with the Apple provider set up, a native Apple sign-in on a preview build returns a session (checklist in the README, "Device checklist (Phase 8, Apple and Google sign-in …)").

## Google

1. **G1. Play Console account (Josie).** play.google.com/console, create a developer account as an **individual** (Decision P8-2), pay the one-time fee and complete identity verification. Wait for approval before the next steps; check the current console for any extra verification.
2. **G2. Create the app (Josie, with Claude).** All apps, Create app: name `Final Meal`, default language English, App (not Game), Free, accept the declarations. Then fill the Set up your app tasks the console lists (see "Store forms" below). The package name `app.finalmeal` is fixed by the first upload (see [`eas.md`](./eas.md)), so it must match the app config exactly.
3. **G3. Internal testing (Josie, Decision P8-3).** Testing, Internal testing, Testers: create an email list and add up to 100 Google-account emails (confirm in the console). Create a release and upload the first build, then copy the testing link ("opt-in URL") to share. **Only people who install from that link are checked by Play Integrity** (Decision P8-12), so tell testers not to install any other copy. Separately, a new personal Play account must run a **closed test with at least 12 testers for 14 days before public release**; internal testing is not affected (Decision P8-2; confirm in the console).
4. **G4. Play Integrity and the service account (Claude, with Josie).**
   1. In the Google Cloud console, create a project for Final Meal (or use the one made for sign-in) and note its **project number**.
   2. Enable the **Play Integrity API** on it (APIs & Services, Library).
   3. In the Play Console, the app, Test and release, App integrity (check the current console), link this Cloud project to the app.
   4. In Cloud, IAM & Admin, Service Accounts, create a service account for the device check. Grant it no roles unless the console requires one: the Play Integrity API only needs to be enabled in the linked Cloud project (confirm in the console). Create a JSON key, save it outside git, and set it as the Supabase secret `GOOGLE_SERVICE_ACCOUNT_JSON` from that file (see "Secrets (names only)" in [`supabase.md`](./supabase.md)). Delete the file afterwards or keep it in Josie's password manager. As with `APPLE_TEAM_ID` (A1), `ATTESTATION_VERIFIER` stays `none` until Task 18 ([`supabase.md`](./supabase.md) step 9).
   5. Put the project number in EAS as `PLAY_CLOUD_PROJECT_NUMBER` (see [`eas.md`](./eas.md)).
5. **G5. Sign-in clients (Claude, with Josie).** In the same Cloud project: APIs & Services, OAuth consent screen (Google Auth platform in newer consoles): app name `Final Meal`, support email `hello@finalmeal.app`, scopes limited to email, profile and openid; the privacy policy link `https://finalmeal.app/privacy` and the home page `https://finalmeal.app`; the authorised domain `finalmeal.app`. Then Credentials, Create credentials, OAuth client ID, three times:
   - **Web application.** Name "Final Meal web". Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`. This gives the web client ID (`GOOGLE_WEB_CLIENT_ID`) and a client secret; the secret goes into the Supabase secret `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` and nowhere else.
   - **iOS.** Bundle ID `app.finalmeal`. This gives `GOOGLE_IOS_CLIENT_ID`; the URL scheme `GOOGLE_IOS_URL_SCHEME` is the reversed client ID, `com.googleusercontent.apps.<…>`, as the console shows it (the "iOS URL scheme"). The build fails by design if the client ID is set without the scheme.
   - **Android.** Package name `app.finalmeal`, plus the signing fingerprint. Google's form for this client asks for a **SHA-1** (confirm in the console); the web link file in [`vercel.md`](./vercel.md) needs the **SHA-256**. Record both for each key (G6). Make one Android client per key if the console wants one per fingerprint.
   Then in Supabase's Google provider, the client IDs are the web ID first, then the iOS and Android IDs, comma separated, with `skip_nonce_check` on (see [`supabase.md`](./supabase.md), "Sign in with Apple and Google"). **Warning:** like Apple, `enabled` is not env-driven, so a plain `supabase config push` turns Google off. Always push with `pnpm config:push -- --project-ref <ref>` (`docs/ops/supabase.md` step 10, `docs/known-gaps.md`). Set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` to that list. While the consent screen is in "Testing", only listed test users can sign in; publish it to "In production" before testers outside Josie's list use it (check the current console).
6. **G6. The signing fingerprints (Claude).** Two keys matter:
   - **Upload key** (the one EAS signs with): `pnpm dlx eas-cli@latest credentials`, platform Android, production, then view the keystore; it lists SHA-1 and SHA-256.
   - **App signing key** (the one Google re-signs with; this is what testers' phones see when they install from Play): Play Console, the app, Test and release, App integrity (check the current console), App signing key certificate, SHA-1 and SHA-256.
   Record all four in the table. `ANDROID_SHA256_CERT_FINGERPRINTS` is the two SHA-256 values separated by a comma, and goes to the Vercel project (see [`vercel.md`](./vercel.md)). Both are listed so links open the app whether it came from Play or from a direct build.

### How we check Google

- The Play Console, App integrity page shows the Cloud project linked and Play Integrity on.
- The service account has no roles unless the console required one (G4), and `GOOGLE_SERVICE_ACCOUNT_JSON` shows in `pnpm exec supabase secrets list` by name only.
- A tester who installs from the internal testing link signs in with Google on the phone (README checklist, Phase 8).
- The Digital Asset Links tester in [`vercel.md`](./vercel.md) passes with the fingerprints recorded here.

## Store forms Josie answers

Claude drafts every answer in [`../store/listing-draft.md`](../store/listing-draft.md); Josie reads, edits and enters them, because the forms are signed by her. The questions come up in these places (check the current console for exact names):

| Where                                                    | What                                                                                               | Draft in                                       |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| App Store Connect, App Information                       | Name, subtitle, category, age rating questions, content rights                                     | Name, Categories, Age rating                   |
| App Store Connect, App Privacy                           | Privacy policy URL and the "nutrition label"                                                       | Apple App Privacy                              |
| App Store Connect, the version page                      | Promotional text, description, keywords, support URL, screenshots, app review contact and notes    | Listing text, URLs, Screenshots                |
| App Store Connect, App Review                            | A review contact (name, phone, email) and any demo account note. Not needed for TestFlight internal testing; needed at App Store submission | Contact                                        |
| Apple export compliance (answered by the build)           | Answered by the build (`ios.config.usesNonExemptEncryption` is false); nothing to do per upload, confirm on the first upload | Other store forms                              |
| Play Console, Set up your app                            | Privacy policy, ads (none), app access, content rating, target audience, data safety, government and financial features (none), account deletion link | Age rating, Google Play Data safety            |
| Play Console, Store settings and Main store listing      | Category, contact email, website, short and full description, screenshots, icon and feature graphic | Listing text, Categories, Screenshots          |

Account deletion: Google asks for a web link that explains how to delete an account and its data. Use `https://finalmeal.app/delete-account`.
