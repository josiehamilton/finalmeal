# Vercel: the web on finalmeal.app (Phase 8 Part B)

This is the runbook for putting the web app (`apps/web`, a Next.js app) live at `https://finalmeal.app`: shared lists, the link preview image, the sign-up that finishes a save or follow, the Privacy Policy, Terms, Help and delete-account pages, and the two files that let phones open `/l/<slug>` links in the app. Related runbooks: [`supabase.md`](./supabase.md) (the backend the web reads), [`stores.md`](./stores.md) (where `APPLE_TEAM_ID` and the signing fingerprints come from), [`eas.md`](./eas.md) and [`sentry.md`](./sentry.md).

**Never secrets.** This page records names and non-secret values. Secret values go into Vercel's environment settings (marked Sensitive) or a file outside git, never into chat or a commit.

**Consoles change.** The Vercel and Cloudflare screens may word things differently; "check the current console" means look at what it shows now.

## Before you start

Josie needs:

- A Vercel account (Pro; the free plan bans commercial use, `docs/needs-from-josie.md` row 6) with two-factor on, signed in with GitHub, with access to `josiehamilton/finalmeal`.
- Access to Cloudflare, where `finalmeal.app` and its DNS live.
- The production Supabase project from Task 15, and the Apple and Google values from [`stores.md`](./stores.md) (`APPLE_TEAM_ID` is needed now; the Android fingerprints need the Play app from G2 and G6, so the web can go live first and be updated afterwards).

## Values to record here

| Value                                                    | Where it comes from                 | Value |
| -------------------------------------------------------- | ----------------------------------- | ----- |
| Vercel team and project name                             | Step 1                              |       |
| Vercel production URL (the `.vercel.app` address)        | Vercel, the project                 |       |
| Supabase project URL (`NEXT_PUBLIC_SUPABASE_URL`)        | Supabase, Settings, API (public)    |       |
| `APPLE_TEAM_ID`                                          | [`stores.md`](./stores.md) A1       |       |
| `ANDROID_SHA256_CERT_FINGERPRINTS`                       | [`stores.md`](./stores.md) G6       |       |
| Date the domain went live                                | Step 5                              |       |
| Date OpenFreeMap's terms were last checked               | Step 8                              |       |

## Environment variables

Set these under the Vercel project, Settings, Environment Variables, for the **Production** environment only. Vercel builds every pushed branch as a Preview, and those builds would have no Supabase values, so recommend Production only: in Project Settings, Git, set an Ignored Build Step so only `main` builds (or turn off Preview deployments); confirm in the console. The `NEXT_PUBLIC_` ones are baked into the page at build time, so **redeploy after changing any of them**.

| Variable                          | Value or where it comes from                                                                                    | Notes |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----- |
| `NEXT_PUBLIC_SUPABASE_URL`        | The production Supabase project URL                                                                             | Public |
| `NEXT_PUBLIC_SUPABASE_KEY`        | The production publishable (anon) key from Supabase, Settings, API                                              | Public by design; never the service key |
| `NEXT_PUBLIC_LINK_ORIGIN`         | `https://finalmeal.app`                                                                                         | Share links and previews use this origin |
| `NEXT_PUBLIC_AUTH_PROVIDERS`      | `apple,google`                                                                                                  | Set only after both providers are on in Supabase ([`supabase.md`](./supabase.md) step 10) |
| `APPLE_TEAM_ID`                   | [`stores.md`](./stores.md) A1                                                                                   | Builds `/.well-known/apple-app-site-association`; until set a placeholder is served and iPhones will not open links in the app |
| `ANDROID_SHA256_CERT_FINGERPRINTS`| The upload and app-signing SHA-256 values from [`stores.md`](./stores.md) G6, comma separated                   | Builds `/.well-known/assetlinks.json`; until set a placeholder is served |
| `SENTRY_DSN`                      | [`sentry.md`](./sentry.md), the web project                                                                     | Not secret |
| `NEXT_PUBLIC_SENTRY_DSN`          | The same DSN                                                                                                    | Not secret; reaches the browser |
| `SENTRY_ORG`, `SENTRY_PROJECT`    | [`sentry.md`](./sentry.md), the web project                                                                     | |
| `SENTRY_AUTH_TOKEN`               | A Sentry auth token (see [`eas.md`](./eas.md) step 8 for how to make one)                                       | **Sensitive.** With it set, the production build uploads source maps; without it the upload is skipped |
| `NEXT_PUBLIC_VERCEL_ENV`          | `production` for Production, `preview` for Preview (set to the value of Vercel's own `VERCEL_ENV`)             | Names the environment on crash reports |

Never set the Supabase service key on Vercel: the web never needs it.

## Steps

1. **Connect the repository (Josie).** In Vercel, Add New, Project, import `josiehamilton/finalmeal`. Josie approves the GitHub app for that one repository. Project name `finalmeal-web`.
2. **Configure the project (Claude, with Josie).** In the import screen or Settings, General:
   - **Framework Preset:** Next.js.
   - **Root Directory:** `apps/web` (turn on "Include source files outside of the Root Directory", because the app uses the packages in `packages/`).
   - **Install Command:** the default (Vercel detects pnpm from the lockfile; the repo pins its version). Build Command: the default `next build`. Node.js version: 22.
   - **Production Branch:** `main`. Check the current console for where each setting sits.
3. **Add the environment variables (Claude, Josie pasting any secret).** Enter every row from the table above for Production. Mark `SENTRY_AUTH_TOKEN` Sensitive.
4. **First deploy (Claude).** Deploy `main` to get a `.vercel.app` address and open `/`, `/privacy`, `/terms`, `/help` and `/delete-account` there. Do the checks below on that address before pointing the real domain at it.
5. **Domain and DNS (Josie, Claude listing the records).** Vercel, the project, Settings, Domains, add `finalmeal.app` (the production domain) and `www.finalmeal.app`, and set `www.finalmeal.app` to **redirect to `finalmeal.app`** (permanent). Vercel then shows the exact DNS records for each; they are normally an `A` record for the apex name (`finalmeal.app`) and a `CNAME` for `www`, but use whatever Vercel shows now. In Cloudflare, DNS, add them, and set them to **DNS only** (grey cloud, not proxied) so Vercel can issue the certificate (check Vercel's current guidance). Keep the records for Resend (email) and Email Routing for `hello@finalmeal.app` as they are. Wait until Vercel shows each domain as Valid Configuration with a certificate. Record the date.
6. **Point the app at it (Claude).** In the Supabase project, the redirect list contains `https://finalmeal.app/auth/callback**` and `site_url` is `https://finalmeal.app` ([`supabase.md`](./supabase.md), "Before the first production push", and step 10). Confirm the Vercel production values for `NEXT_PUBLIC_LINK_ORIGIN` and `NEXT_PUBLIC_SUPABASE_URL`, then redeploy.
7. **Link files (Claude, after `APPLE_TEAM_ID` and the fingerprints are set).** Redeploy, then run the two checks below.
8. **Terms check (Claude).** The web map uses OpenFreeMap tiles. Re-read OpenFreeMap's current terms and capacity (openfreemap.org) for use by an app with real users and record the date above. If anything limits commercial or high-volume use, tell Josie before launch: the fallback is a paid tile provider or self-hosting tiles, which is a product decision.

## How we check it worked

- `https://finalmeal.app` loads over https, and `https://www.finalmeal.app` redirects to it.
- **The four legal pages** each return 200 and show their title and the contact `hello@finalmeal.app`: `/privacy`, `/terms`, `/help`, `/delete-account`. The store listings point at `/privacy` and `/help`, and Google asks for `/delete-account`.
- **Apple's link file:** `https://finalmeal.app/.well-known/apple-app-site-association` returns JSON (content type `application/json`) with `appIDs` of `<APPLE_TEAM_ID>.app.finalmeal` (the real Team ID, not `TEAMID0000`) and the path `/l/*`. Then run it through Apple's AASA validator (a third-party or Apple-provided checker; check the current options, Apple's own Search Validation tool was retired) and, once an app build is installed, long-press a `https://finalmeal.app/l/<slug>` link on an iPhone: it should offer to open in Final Meal.
- **Google's link file:** `https://finalmeal.app/.well-known/assetlinks.json` returns JSON with `package_name` `app.finalmeal` and your real SHA-256 values (not all `00`). Test it with Google's Digital Asset Links API tester (`https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://finalmeal.app&relation=delegate_permission/common.handle_all_urls`) and, on a Play-installed build, `adb shell pm get-app-links app.finalmeal` showing `verified`.
- **The preview image:** open `https://finalmeal.app/l/<a real slug>/preview` for a shared list. It should be an image in Instrument Serif (the wordmark), Newsreader (the tagline) and Manrope, not a fallback font. If the fonts fall back, the font files were not included in the serverless function (a fault in the build's file tracing); tell Claude, it is a code fix. Paste a share link into a message to see the link preview.
- **Sign-up:** with `NEXT_PUBLIC_AUTH_PROVIDERS` set, the web sign-up shows Apple, Google and email, and a Google or Apple sign-in returns to `https://finalmeal.app/auth/callback` and finishes.
- **Crash reports:** a test error reaches the web project in Sentry with no email, name or IP address ([`sentry.md`](./sentry.md)).
- **Credits:** the map shows OpenFreeMap's attribution and the web footer carries the data credits (Overture Maps and others, from `packages/core/src/legal.ts`).
