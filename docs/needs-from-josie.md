# What Claude needs from Josie

A running list, newest needs added as they come up. Nothing here blocks today's work unless marked **Blocking**. When something is done, tell Claude and it gets moved to "Done".

**Rule for keys and passwords:** never paste them into chat or commit them. Each item says where to put it.

## Accounts and keys

| # | What | Why | Needed by | How |
|---|---|---|---|---|
| 3 | **Apple Developer Program** ($99/year) | Sign in with Apple, TestFlight, App Store | Phase 8 | Enrol at developer.apple.com with your Apple ID. |
| 4 | **Google Play Console** ($25 once) | Android testing and the Play Store | Phase 8 | Sign up at play.google.com/console. |
| 5 | **Supabase account** (cloud) | The production backend (about $25–35/month on Pro) | Phase 8 | Sign up at supabase.com. Claude sets up the project with you. |
| 6 | **Vercel account** | Hosting the web pages (about $20/month on Pro; the free plan bans commercial use) | Phase 8 | Sign up at vercel.com with GitHub. |
| 7 | **Expo account** | Cloud builds for iPhone and Android | Phase 8 | Sign up at expo.dev. |
| 8 | **Email sending service** (e.g. Resend) | Sending real sign-in codes from your domain | Phase 8 (needs the domain) | Sign up when we get there; Claude walks you through it. |
| 9 | **Sentry account** (free tier) | Crash reports from the app and web | Phase 8 | Sign up at sentry.io. |
| 9b | **Geoapify account** (chosen 2026-12-05; free tier) | Puts custom spots on the map in production. Locally a mock geocoder is used. | Needed by Phase 8 | Key goes in Supabase secrets as `GEOAPIFY_API_KEY`, never in chat. Claude will say exactly where when we get there. |

## Design

| # | What | Needed by |
|---|---|---|
| 10 | **Final app icon and splash image.** The app uses a placeholder ember skull for now. Give Claude the source art and it re-runs `pnpm brand:assets`. | Phase 8 |

## Decisions

| # | Decision | Needed by | Current default |
|---|---|---|---|
| 12 | How often ads appear in the feed, and whether they're sold directly to restaurants or through an ad network | After the MVP | About every 5th card, restaurants directly |
| 13 | Pricing for removing ads (or a subscription) | After Claude's running-cost model | Not built yet |

## Done

- 2026-12-05: Promoting a dish you already had (16): when your new photo or note would replace the old one, the app asks first. Title "Use your new photo and note?" (or "…photo?" / "…note?"), message "This dish already has a photo and note from before.", buttons "Keep the old ones", "Use the new ones" and "Cancel" (singular when only one clashes). Tags are always added. Asked once, on Add or Swap. Wording is Claude's; say if you want it changed.
- 2026-12-05: Chosen tags (17): the folded "Add tags" row lists them, e.g. "Ramen · Vegan · Rainy day" (food type, dietary, then your own), on Add dish and on Edit dish; with none it still says "Optional · food type, dietary, your own".
- 2026-12-05: Canvas Privacy board (11) updated to the newer privacy rule, matching the app: Public "Anyone can see your profile, picks and lists" / "People can follow you straight away"; Private "People can still find you by name", "Your picks, lists and home city are only for followers you approve", "Your picks still help the map, without your name", "Lists you share by link still show you"; the home city switch says "Shown on your profile."
- 2026-12-05: Decisions reviewed with Josie, one by one. Kept as built: 14 (cloud sessions install the project themselves), 15 ("All five seats taken"), 18 (daily spot-limit copy), 19 (You tab filters; More filters, per-row Promote and the group chevron wait until after launch), 20 (Phase 4 feed and privacy rules), 21 and 24 (Saved tab; saves from removed or private picks stay, without the photo), 22, 23, 25 and 26 (Follow buttons ember everywhere and the new empty-state copy), 27a–27f and 33a–33b (how Discover works), 28–31 and 37 (Discover details, including the × close button), 34a and 35a (search taps; pin counts are everyone trusted, not just the filter), 34b ("Suggested for you" reasons wait until after launch), 35b and 36a–36d (List view, profile and Saved maps, new copy), and 38 (Overture data choices). Food trucks from Overture that have a usual spot get a map pin; trucks added by hand still never do. Geocoding provider (32): Geoapify. Changing: 16 and 17 (see above). Still open on purpose: 12 (ads) and 13 (remove-ads pricing), after the MVP.
- 2026-12-05: Restaurant data: switched from Foursquare to Overture Maps (no account or token needed). Foursquare's developer terms treated the data as confidential and let Foursquare use our name in marketing; Overture's licences don't.
- 2026-12-05: Domain bought: **finalmeal.app** (registered at Cloudflare, which also runs its DNS). The code still uses the placeholder `finalmeal.example` until Phase 6 (sharing) merges; then Claude swaps it in one change. DNS records for the web pages, app links and sign-in email come in Phase 8, with Claude walking Josie through them in Cloudflare. `.app` names only work over HTTPS (browsers enforce it), which the hosting plan already assumes.
- 2026-10-27: GitHub repo and sign-in (`gh auth login`).
- 2026-10-27: Docker Desktop, Android Studio, the iPhone 17 simulator and the Pixel 10 emulator set up.
- 2026-10-27: Cloud environment set up with the image pre-pull setup script.
- 2026-10-27: Decisions: privacy rules for private members, profile filter style (chip row), placeholder domain and icon, the post-meal diary framing (no "I'm here now", addresses instead of map pins).
