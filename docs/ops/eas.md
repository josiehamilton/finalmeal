# Expo and EAS: builds for testers (Phase 8 Part B)

This is the runbook for turning the app into builds Josie and her testers install from TestFlight and Google Play internal testing. EAS (Expo Application Services) is Expo's cloud build and submit service. Related runbooks: [`stores.md`](./stores.md) (Apple and Google accounts, keys and IDs), [`supabase.md`](./supabase.md) (the production backend), [`vercel.md`](./vercel.md) (the web) and [`sentry.md`](./sentry.md) (crash reports).

**Never secrets.** This page records names and non-secret IDs. Secret values go straight into EAS (as secrets), Supabase secrets or a file outside git, never into chat or a commit. Values prefixed `EXPO_PUBLIC_` end up inside the app, so they can never be secret (the Supabase publishable key is built to be public).

**Consoles change.** The commands below are current as of writing; the Expo site and `eas` may word things differently, so check the current docs if one fails. Anything marked "(confirm in the console)" is a detail I could not be sure of.

## Before you start

Josie needs:

- An Expo account (`docs/needs-from-josie.md` row 7) with two-factor on, and to be added as owner of an Expo organisation or use her personal account (her choice; personal is simplest).
- Her Apple Developer and Google Play accounts from [`stores.md`](./stores.md), steps A1 to A3 and G1 to G6 done or in progress. The first iPhone build needs the Apple account; the first Android build can be made before Play approves, but cannot be submitted until it does.
- To be at the keyboard for Apple sign-in and two-factor prompts when `pnpm dlx eas-cli@latest credentials` or the first build asks.

Claude needs from earlier tasks: the production Supabase URL and publishable key (Task 15), the Sentry DSN and org and project names ([`sentry.md`](./sentry.md)), and the Google client IDs and Play cloud project number from [`stores.md`](./stores.md).

## Values to record here

| Value                                          | Where it comes from           | Value |
| ---------------------------------------------- | ----------------------------- | ----- |
| Expo account or organisation name              | expo.dev                      |       |
| Expo project ID (`EAS_PROJECT_ID`)             | Step 2 (`pnpm dlx eas-cli@latest init`)           |       |
| Expo project slug                              | `finalmeal` (from the config) |       |
| First iOS build number and date                | Step 7                        |       |
| First Android build (version code) and date    | Step 7                        |       |
| TestFlight internal group name                 | [`stores.md`](./stores.md) A8 |       |
| Play internal testing link (opt-in URL)        | [`stores.md`](./stores.md) G3 |       |
| Enhanced push security on? (yes or no)         | Step 6                        |       |

## Build profiles (already in `apps/mobile/eas.json`)

| Profile                  | For                                            | What it does                                                                                                      |
| ------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `development`            | Developer builds on a phone                    | `APP_VARIANT=development`, a development client, internal distribution                                            |
| `development-simulator`  | The iPhone simulator on Josie's Mac            | Same as `development`, for the simulator                                                                          |
| `preview`                | Testing a hosted backend before the stores     | `APP_VARIANT=preview`, internal distribution. Needs a hosted (https) Supabase URL or the build stops             |
| `production`             | TestFlight and Play internal testing           | `APP_VARIANT=production`, the build number (iOS) and version code (Android) go up by themselves (`autoIncrement`, with `appVersionSource: remote` keeping the counter in EAS); the user-facing version (`0.1.0`) still comes from `app.config.ts` |

Preview and production builds refuse to build without a hosted Supabase URL (the message is "Production builds need the production Supabase URL."), and they switch App Attest to Apple's production servers.

## Environment variables per profile

Set these in EAS (expo.dev, the project, Environment variables, or `pnpm dlx eas-cli@latest env:create`), one value per EAS environment (development, preview, production). The build profile with the same name picks its environment; check the current Expo docs, and if a build ignores a value, add `"environment": "<name>"` to that profile in `eas.json` (a code change, so ask Claude). Plain text means anyone on the Expo project can read it; secret means it is write-only.

| Variable                                 | Visibility        | development | preview | production | Where the value comes from                                                      |
| ---------------------------------------- | ----------------- | ----------- | ------- | ---------- | ------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL`               | plain text        | not needed (`env:local`)       | hosted  | hosted     | Supabase project, Settings, API (the project URL)                               |
| `EXPO_PUBLIC_SUPABASE_KEY`               | plain text (public) | local     | hosted  | hosted     | Supabase project, Settings, API (the publishable or anon key, never the service key) |
| `EAS_PROJECT_ID`                         | plain text        | yes         | yes     | yes        | Step 2                                                                          |
| `APPLE_SIGN_IN`                          | plain text        | off         | `on`    | `on`       | The value `on` shows the Apple button; set it only once the Apple provider is on in Supabase |
| `GOOGLE_WEB_CLIENT_ID`                   | plain text        | optional    | yes     | yes        | [`stores.md`](./stores.md) G5                                                   |
| `GOOGLE_IOS_CLIENT_ID`                   | plain text        | optional    | yes     | yes        | [`stores.md`](./stores.md) G5                                                   |
| `GOOGLE_IOS_URL_SCHEME`                  | plain text        | optional    | yes     | yes        | [`stores.md`](./stores.md) G5. Required whenever `GOOGLE_IOS_CLIENT_ID` is set  |
| `PLAY_CLOUD_PROJECT_NUMBER`              | plain text        | no          | yes     | yes        | [`stores.md`](./stores.md) G4. Without it Android sends no device-check token   |
| `SENTRY_DSN`                             | plain text        | no          | yes     | yes        | [`sentry.md`](./sentry.md), the app project (not secret)                        |
| `SENTRY_ORG`, `SENTRY_PROJECT`           | plain text        | no          | yes     | yes        | [`sentry.md`](./sentry.md), the app project                                     |
| `SENTRY_AUTH_TOKEN`                      | **secret**        | no          | yes     | yes        | Step 8                                                                          |

Google sign-in on iPhone needs Sign in with Apple too (App Review 4.8): a `preview` or `production` build with `GOOGLE_IOS_CLIENT_ID` set fails unless `APPLE_SIGN_IN=on`.

Leave `EXPO_PUBLIC_LINK_ORIGIN` unset on preview and production: the app then uses `https://finalmeal.app`. For a development build that talks to the local stack, `pnpm env:local` writes its own files and nothing needs to go into EAS.

Check what EAS holds, by name and visibility only: `pnpm dlx eas-cli@latest env:list production` (and `preview`).

## Steps

1. **Install and log in (Claude).** In `apps/mobile`, `pnpm dlx eas-cli@latest login` (Josie approves any two-factor prompt) and check with `pnpm dlx eas-cli@latest whoami`. `eas-cli` is not a dependency of the repo, so every command here runs as `pnpm dlx eas-cli@latest <command>`. After the first run, pin to the version it shows (for example `eas-cli@<version>`), or Part B may add `eas-cli` as a devDependency instead.
2. **Create the project (Claude, with Josie).** `pnpm dlx eas-cli@latest init`. It creates the Expo project for the slug `finalmeal` and prints a project ID. Because `app.config.ts` is dynamic, EAS may ask you to add the ID to the config by hand; do not. The app reads it from the variable `EAS_PROJECT_ID`, so record the ID in the table above. The ID is not a secret. The EAS command line reads the project from the app config on Claude's machine, so **export `EAS_PROJECT_ID=<id>` in the shell before every `eas` command run in `apps/mobile`** (steps 3 to 10), and also keep it in all three EAS environments for cloud builds. Check: `EAS_PROJECT_ID=<id> pnpm dlx eas-cli@latest project:info` succeeds. Later option (a code change, not part of this task): commit the ID as a default in `app.config.ts`.
3. **Set the environment variables (Claude, Josie reading the values from consoles).** Add each row of the table above with `pnpm dlx eas-cli@latest env:create`, choosing the environment and visibility. Josie never types a secret into chat: when a value is secret (only `SENTRY_AUTH_TOKEN` here), Josie pastes it into the terminal prompt or the Expo website herself.
4. **Credentials (Claude, with Josie at the prompts).** `pnpm dlx eas-cli@latest credentials`:
   - **iOS, production:** let EAS manage signing. It signs in with Josie's Apple ID, creates the distribution certificate and provisioning profile, registers the App ID capabilities if missing, and holds the push key ([`stores.md`](./stores.md) A2 and A3).
   - **Android, production:** let EAS generate and hold the upload keystore. Then read its SHA-1 and SHA-256 and record them in [`stores.md`](./stores.md) G6. Never download the keystore into git.
5. **Check before a long build (Claude).** `pnpm dlx eas-cli@latest env:list production` shows every name from the table; `pnpm dlx eas-cli@latest build:configure` (only if it asks) leaves `eas.json` as committed. A quick config check: in `apps/mobile`, `APP_VARIANT=production EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co pnpm exec expo config --type public` should print without an error.
6. **Push security (Claude, Josie).** The `push-dispatch` function sends pushes through Expo. If Josie turns on Expo's enhanced push security (expo.dev, the project, Settings, Notifications; check the current console), create an access token (Account settings, Access tokens) and set it as the Supabase secret `EXPO_ACCESS_TOKEN` (see [`supabase.md`](./supabase.md) step 9). Record whether it is on above. Real pushes (`PUSH_SENDER=expo`) are switched on in Task 18, not here.
7. **Build (Claude).** For both platforms at once: `pnpm dlx eas-cli@latest build --profile production --platform all`. iOS asks Josie for Apple sign-in the first time; Android builds an app bundle (`.aab`). Wait for both to finish (about 15 to 30 minutes each; the queue on the free Expo plan can be longer, check the current plan). For a faster check of a hosted backend without the stores, use `--profile preview`. Record the build numbers above.
8. **Source maps (Claude, once).** Create a Sentry auth token (Sentry, Settings, Developer settings, Custom integrations or Auth tokens; check the current console) with project release permissions, and set it as `SENTRY_AUTH_TOKEN` in EAS as a secret for preview and production. The build then uploads the readable crash information by itself; without it the Sentry plugin turns the upload off and crashes show scrambled code. Also switch on the scrubbing settings in [`sentry.md`](./sentry.md). Check: after a build, the Sentry release for the app shows uploaded source maps (Sentry, the project, Settings, Source Maps).
9. **Submit to TestFlight (Claude, Josie at the prompts).** `pnpm dlx eas-cli@latest submit --platform ios --profile production --latest`. The first time it asks for the Apple sign-in, or it can create an App Store Connect API key and keep it in EAS. The build appears in App Store Connect, TestFlight after Apple's processing (usually 10 to 30 minutes). No export-compliance question should be asked (the build declares standard encryption only; confirm on the first upload; see [`stores.md`](./stores.md), "Store forms"). Add the build to the internal group.
   - **If App Store Connect emails an ITMS-91053 or ITMS-91061 warning** (a missing privacy manifest or a missing required-reason declaration), add the reason code it names to `ios.privacyManifests` in `apps/mobile/app.config.ts`, or update the SDK it names, then build again. The manifest is checked in CI by the `prebuild` job (`scripts/check-prebuild.mjs`).
10. **Submit to Google Play internal testing (Claude, Josie).** The very first build must be uploaded by hand: download the `.aab` from the build page and upload it in the Play Console, Testing, Internal testing, Create release (Google requires this once before its API accepts uploads; confirm in the console). Later builds can use `pnpm dlx eas-cli@latest submit --platform android --profile production --latest`, which needs a **separate** Google service account with Play Console release permission (not the Play Integrity one from [`stores.md`](./stores.md) G4); create it then, keep its JSON outside git, and give it to EAS when prompted. If Josie would rather not create it, repeat the manual upload each time.
11. **Install (Josie).**
    - **iPhone:** install the TestFlight app from the App Store, accept the email invitation (or open the link in the TestFlight group), then Install.
    - **Android:** open the Play internal-testing link on the phone, accept the invitation with the Google account on the list, then install from Google Play. Install only from this link, so the device check passes ([`stores.md`](./stores.md) G3).
12. **Tell Claude what happened (Josie).** Open the app, sign in, and report anything that looks different from the canvas. The full tester run is Task 18.

## How we check it worked

- `pnpm dlx eas-cli@latest build:list` shows the production iOS and Android builds as **finished**, with the right version and build number.
- On Josie's iPhone, TestFlight shows `Final Meal` and the app opens to the Welcome screen, signs in and loads data from the production backend (not the local one).
- On her Android phone, the Play listing shows `Final Meal` from internal testing and the app opens the same way.
- The app's About screen shows the build's version (`0.1.0`).
- A test crash on a preview build reaches Sentry with readable code and no email or name ([`sentry.md`](./sentry.md)). Source-map upload is confirmed in Sentry, not on the device.
- `pnpm dlx eas-cli@latest env:list production` shows `SENTRY_AUTH_TOKEN` as a secret and the others by name.
- If a build stops with "Production builds need the production Supabase URL.", `EXPO_PUBLIC_SUPABASE_URL` is missing or points at a local address for that environment.
