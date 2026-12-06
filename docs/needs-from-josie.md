# What Claude needs from Josie

A running list, newest needs added as they come up. Nothing here blocks today's work unless marked **Blocking**. When something is done, tell Claude and it gets moved to "Done".

**Rule for keys and passwords:** never paste them into chat or commit them. Each item says where to put it.

## Accounts and keys

| # | What | Why | Needed by | How |
|---|---|---|---|---|
| 1 | **Restaurant data access** (Hugging Face read token, or possibly a free Foursquare portal account instead) | Download the free Foursquare restaurant data. It pulls real Vancouver spots once, then the global import for launch. | Phase 3 (until then the app uses the sample restaurants) | **Wait for Claude to confirm which one.** Foursquare's docs say the data now comes through their own portal, and the Hugging Face copy may be out of date. Claude will check the first time you're both on the Mac. If it's Hugging Face: create a free account at huggingface.co, accept the terms on huggingface.co/datasets/foursquare/fsq-os-places, then Settings → Access Tokens → create a **Read** token, and add `HF_TOKEN=<token>` to `~/Documents/FinalMeal/.env.local` (git ignores this file). |
| 3 | **Apple Developer Program** ($99/year) | Sign in with Apple, TestFlight, App Store | Phase 8 | Enrol at developer.apple.com with your Apple ID. |
| 4 | **Google Play Console** ($25 once) | Android testing and the Play Store | Phase 8 | Sign up at play.google.com/console. |
| 5 | **Supabase account** (cloud) | The production backend (about $25–35/month on Pro) | Phase 8 | Sign up at supabase.com. Claude sets up the project with you. |
| 6 | **Vercel account** | Hosting the web pages (about $20/month on Pro; the free plan bans commercial use) | Phase 8 | Sign up at vercel.com with GitHub. |
| 7 | **Expo account** | Cloud builds for iPhone and Android | Phase 8 | Sign up at expo.dev. |
| 8 | **Email sending service** (e.g. Resend) | Sending real sign-in codes from your domain | Phase 8 (needs the domain) | Sign up when we get there; Claude walks you through it. |
| 9 | **Sentry account** (free tier) | Crash reports from the app and web | Phase 8 | Sign up at sentry.io. |
| 9b | **Geocoding provider account** (recommended: Geoapify, free tier; alternative: OpenCage) | Puts custom spots on the map in production. Locally a mock geocoder is used. | Needed by Phase 8 | Key goes in Supabase secrets as `GEOAPIFY_API_KEY`, never in chat. Claude will say exactly where when we get there. |

## Design

| # | What | Needed by |
|---|---|---|
| 10 | **Final app icon and splash image.** The app uses a placeholder ember skull for now. Give Claude the source art and it re-runs `pnpm brand:assets`. | Phase 8 |
| 11 | **Canvas update for the Privacy screen.** The app follows the newer privacy rule, so the canvas board is out of date. Optional; Claude can update the board whenever you like. | Any time |

## Decisions

| # | Decision | Needed by | Current default |
|---|---|---|---|
| 12 | How often ads appear in the feed, and whether they're sold directly to restaurants or through an ad network | After the MVP | About every 5th card, restaurants directly |
| 13 | Pricing for removing ads (or a subscription) | After Claude's running-cost model | Not built yet |
| 14 | Optional: allow a startup hook so cloud sessions install the project automatically | Any time | Sessions run `pnpm install` themselves (fine as is) |
| 15 | Copy for First landing when all five Final Meal spots are filled (it said "0 seats left") | Phase 3 wrap-up | Placeholder: "All five seats taken", and the button becomes "Add an Honorable Mention". Swap in your wording any time. |
| 16 | When someone promotes a dish they already had ("Make it a Final Meal instead"), what happens to the photo, note and tags they just entered? | Phase 3 wrap-up | Tags are added; the new photo and note fill in only if the pick had none (nothing is overwritten) |
| 17 | Should the collapsed "Add tags" row list the chosen tags (e.g. "Ramen · Vegan · Rainy day")? Today it always says "Optional · food type, dietary, your own" | Any time | Not built; Claude recommends showing them |
| 18 | Copy for the daily limit on adding new spots (20 a day) | Any time | "You’ve added a lot of spots today. Try again tomorrow." |
| 19 | You tab filters: the empty copy "No honorable mentions match this filter.", tab counts that follow the filter, and leaving out More filters, per-row Promote and the group chevron for now | Any time | Built as described; say if any should change |
| 20 | **Phase 4 social & feed choices** (all built with these defaults; plan `docs/superpowers/plans/2026-11-03-phase-4-social-feed.md`, "Decisions for Josie"): Nearby = spots within 25 km of your home city; no Trending tab; follow requests in Activity with Approve / Decline; going Private keeps followers, going Public approves pending requests; only the four push toggles shown; no milestone or invite notifications in the MVP; caption "#2 on their Final Meal"; personal tags never shown to others; new empty-state copy ("Nothing new yet.", "Nothing nearby yet.", "No activity yet.", "Nothing saved yet.", "This account is private" / "Follow to see their picks."). | Any time | As listed |
| 21 | Saved tab chips: "Final Meals" and "Honorable" filter by the tier of the friend's pick you saved from. If they removed that pick or went private, the save shows only under All (and Nearby) and loses its photo. | Any time | As described |
| 22 | Profiles and follow lists: Follow buttons are ember everywhere (the FeedEmpty board shows bone buttons in its Popular list), and new empty copy: "No Final Meal dishes yet.", "No Final Meal dishes match this filter.", "No suggestions yet. Search for a friend by name or @handle.", "This profile isn't available.", "Your request is waiting for approval." | Any time | As listed |
| 23 | Feed details not on the canvas: the Following / Nearby tab row also shows above the empty state; the Honorable badge on cards is a dark pill with an outline; a failed next page shows "Try again" at the bottom; search boxes say "Search followers" / "Search following" / "Search people". | Any time | As listed |
| 24 | Saved tab details: the "Remove from Saved" alert has a title only; Nearby with no home city shows a "Choose home city" button; the filter chips hide when nothing is saved; long-press remove is also an accessibility action. | Any time | As listed |
| 25 | Activity and notification settings: a new neutral colour token for a switch that's off (`switchOff` #3A3530, from the board); Follow back in Activity uses the shared 36 px pill (board shows 34); the empty Activity state has no board, so Claude styled it (Newsreader italic title, centred body); Log out waits at most 3 seconds to forget the phone's push token. | Any time | As listed |
| 26 | "Popular near <city>" (Find people) can include people who aren't actually near; and opening a private account's pick after losing access shows the same "That pick isn’t there any more." as a removed pick. | Any time | As described |
| 27a | **Phase 5 Discover: where the map runs** (built with this default; plan `docs/superpowers/plans/2026-11-05-phase-5-discover.md`, "Decisions for Josie"): the map runs in a web view until the test builds. | Any time | As listed |
| 27b | **Phase 5 Discover: distance**: measured from the map's centre, starting at "Any"; never from where you are. | Any time | As listed |
| 27c | **Phase 5 Discover: who is on the map**: trusted accounts, people you follow and you; private members are never named on Discover. | Any time | As listed |
| 27d | **Phase 5 Discover: food trucks and pop-ups** never get a pin. | Any time | As listed |
| 27e | **Phase 5 Discover: filter logic**: "any of these food types" and "any of these dietary tags", and all of the kinds together. | Any time | As listed |
| 27f | **Phase 5 Discover: one Search screen** replaces Find people; new copy is listed in the plan. | Any time | As listed |
| 28 | Map callouts (the label under a selected pin) use the phone's system font instead of Manrope until the test builds bundle the map library. | Phase 8 | System font for now |
| 29 | Discover details: the selected-spot sheet has a small × close button (the board has none; needed when the map fails or with a screen reader); zoomed far out (below city zoom), the title says "N picks here" instead of naming a city; new labels "Show picks", "Loading", "Close", and "No picks here yet." in List view. | Any time | As described |
| 30 | Search details: a spot with no fixed point (a food truck, or an address not yet found) shows its city instead of a distance and moves Discover to that city; Dishes and Spots show no hint text before you type. | Any time | As described |
| 31 | Profile and Saved maps: the footer lists cities busiest first (e.g. "Sushi · Tokyo, Vancouver, New York"); Saved's map says "None of these spots are on the map yet." when none of your saves has an exact spot. | Any time | As described |
| 32 | **Geocoding provider** (Phase 5 decision 6): Claude recommends Geoapify (free tier fits early use, results may be stored, OpenStreetMap data with attribution), with OpenCage as the alternative; Claude re-checks their current terms when you choose. Until then production geocoding is off and custom spots stay off the map. | Before testers (Phase 8) | Geoapify |
| 33a | **Discover chips** (Phase 5 decision 8): All / Final Meals / Honorable is one choice; `Following` is a separate on/off chip showing only people you follow. | Any time | As described |
| 33b | **Discover Filters dot** (Phase 5 decision 8): it counts distance and tags only. | Any time | As described |
| 34a | **Search taps** (Phase 5 decision 10): a dish opens one pick of it (yours, then a friend's, then a public one), or the map when none is open to you; a spot moves the Discover map there. | Any time | As described |
| 34b | **Search suggestions** (Phase 5 decision 11): "Suggested for you" keeps the Phase 4 `#1 · <dish>` lines; the board's reasons ("Also has…", "Followed by…", "Popular in…") aren't built. | Any time | As described |
| 35a | **Selected pin** (Phase 5 decision 12): the sheet lists every matching dish at that spot, and its counts ("Honorable for 6 people · Final Meal for 2") are trusted counts across everyone, not just the filter. | Any time | As described |
| 35b | **List view** (Phase 5 decision 13): no board; a full list of the dishes in view, styled like search rows, with `Map view` to go back. | Any time | As described |
| 36a | **Profile maps** (Phase 5 decision 14): profile Map tabs show a short place card when you tap a pin. | Any time | As described |
| 36b | **Saved's map** (Phase 5 decision 14): Saved's `Map view` button switches between the grid and a map. | Any time | As described |
| 36c | **First landing** (Phase 5 decision 15): `See the map` opens Discover; `Share these` stays hidden until Phase 6. | Any time | As described |
| 36d | **New copy not on the canvas** (Phase 5 decision 15): `No picks here yet.` / `Move the map or zoom out to find more.`, `No picks match these filters.` / `Reset filters`, `Zoom in to see every pick.`, `Set your home city to start the map there.`, `The map didn’t load.`, `Search dishes, spots and people.`, `No matches for “<q>”.`, `No picks on the map yet.`, `Show 1 pick` / `No picks match`, `All picks`, and the Filters `More` chip. | Any time | As described |
| 37 | **Distances after a Search focus**: after Search sends you to a place, distances are measured from the map centre before the jump (otherwise every distance reads 0 m). | Any time | As described |

## Done

- 2026-12-05: Domain bought: **finalmeal.app** (registered at Cloudflare, which also runs its DNS). The code still uses the placeholder `finalmeal.example` until Phase 6 (sharing) merges; then Claude swaps it in one change. DNS records for the web pages, app links and sign-in email come in Phase 8, with Claude walking Josie through them in Cloudflare. `.app` names only work over HTTPS (browsers enforce it), which the hosting plan already assumes.
- 2026-10-27: GitHub repo and sign-in (`gh auth login`).
- 2026-10-27: Docker Desktop, Android Studio, the iPhone 17 simulator and the Pixel 10 emulator set up.
- 2026-10-27: Cloud environment set up with the image pre-pull setup script.
- 2026-10-27: Decisions: privacy rules for private members, profile filter style (chip row), placeholder domain and icon, the post-meal diary framing (no "I'm here now", addresses instead of map pins).
