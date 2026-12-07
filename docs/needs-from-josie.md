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
| 36c | **First landing** (Phase 5 decision 15): `See the map` opens Discover. `Share these` (built in Phase 6) sits on You and the profile map, not First landing, and opens Share a list with that chip's picks. | Done (Phase 6) | As described |
| 36d | **New copy not on the canvas** (Phase 5 decision 15): `No picks here yet.` / `Move the map or zoom out to find more.`, `No picks match these filters.` / `Reset filters`, `Zoom in to see every pick.`, `Set your home city to start the map there.`, `The map didn’t load.`, `Search dishes, spots and people.`, `No matches for “<q>”.`, `No picks on the map yet.`, `Show 1 pick` / `No picks match`, `All picks`, and the Filters `More` chip. | Any time | As described |
| 37 | **Distances after a Search focus**: after Search sends you to a place, distances are measured from the map centre before the jump (otherwise every distance reads 0 m). | Any time | As described |
| 38 | **Restaurant data choices** (Overture Maps, plan `docs/superpowers/plans/2026-12-05-places-overture.md`): keep places Overture is at least 50% sure exist; food means restaurants, cafés, bakeries, bars, breweries, wineries and food trucks with a usual spot; city names are tidied ("VANCOUVER" becomes "Vancouver"); closed places are hidden from search. | Any time | As listed |
| 39 | **Phase 6:** Private accounts' shared links. The spec says both that a private person's shared lists show their name to anyone with the link, and that going private updates the list. Claude's reading: a link works for anyone who has it and shows the owner, public or private; a private account's lists never show in Search; its rows don't open picks for people it hasn't approved; and its new links get a short random ending so they can't be guessed. The alternative is that going private turns off existing links for everyone but approved followers. | Phase 7 (safety) | As described (links work for anyone who has them) |
| 40 | **Phase 6:** Your lists. The board shows lists built automatically from your picks and tags, not shared links. Claude kept those cards (cities, food types, tags) and added a Shared links section at the top where each link opens and can be renamed, given a note, and turned off or on. Links are never deleted. | Any time | As described |
| 41 | **Phase 6:** Link addresses are made from the list name (`josies-vancouver`), with `-2`, `-3` if the name is taken. Mixed case works (`/l/Josies-Vancouver`). Renaming a list never changes its link, and an old link is never handed to someone else. | Any time | As described |
| 42 | **Phase 6:** Web sign-up. Saving, following, `Join free`, `Create your Final Meal` and `Open in app` on the web open the sign-up sheet. `Continue with email` runs a four-step sign-up (email, code, name, handle), then finishes the save or follow and returns to the list. Home city and photo are finished in the app. Apple and Google sign-in and the store buttons stay hidden until Phase 8. | Any time | As described |
| 43 | **Phase 6:** Sharing `Your five` without a story image. Story images aren't in the MVP, so the Share hub's `Final Meal` card opens the same link screen as the others, and the Link / Story image toggle isn't built. | Later (story images) | As described |
| 44 | **Phase 6:** Default list names: `Josie’s Final Meal`, `Josie’s picks` (everything), `Josie’s Vancouver`, `Josie’s Sushi`, `Vegan in Tokyo` (city plus tag), otherwise `Josie’s list`. Anyone can rename before sharing. | Any time | As described |
| 45 | **Phase 6:** `Everything` includes every pick, Final and Honorable, in every city. Lists show both unless you turn one off, and the web shows Honorable Mentions too. | Any time | As described |
| 46 | **Phase 6:** Sharing the same list twice gives the same link (and updates its name) instead of making a new one. A turned-off list isn't reused: sharing that filter again makes a new link. | Any time | As described |
| 47 | **Phase 6:** A turned-off or missing link shows `This list isn’t available.` with `The link may have been turned off, or the list was removed.` on the web (with `Get Final Meal`) and `The link may have been turned off.` in the app. Someone you've blocked, or who blocked you, sees the same. | Any time | As described |
| 48 | **Phase 6:** Limit of 30 new lists a day per person (`You’ve made a lot of lists today. Try again tomorrow.`). Sharing an existing list again doesn't count. | Any time | 30 a day |
| 49 | **Phase 6:** Link preview image (what shows when a link is pasted in a chat): styled like the ShareCard board, with the skull and wordmark, `@josiehamilton shared a list`, the list name, `8 picks at 6 spots`, the first five dishes and the link. A missing list gets the brand card. | Any time | As described |
| 50 | **Phase 6:** `Save all` on a shared list is built: it saves every dish you haven't saved and tells the owner once. Saving a single dish tells them as a normal save. | Any time | As described |
| 51 | **Phase 6:** No distances on shared lists or the web (the web map board shows `1.8 km`, but there is no position to measure from). Directions open Google Maps on the web and the phone's map app in the app. | Any time | As described |
| 52 | **Phase 6:** Web banner wording: `Save Josie’s picks, follow this list and build your own Final Meal. Free.` (the board says `follow her list`, and we don't know anyone's pronouns). The web also gets a small `Follow` link after `shared a list`, since the spec says following from the web opens the sign-up sheet. | Any time | As described |
| 53 | **Phase 6:** Search finds shared lists from public accounts that are trusted, that you follow, or yours, matched by name, busiest first. The Feed's search has no lists. | Any time | As described |
| 54 | **Phase 6:** Not shared: single picks and other people's profiles have no Share button (no web page for them in the MVP). You can't change what a shared list includes after sharing (make a new one). Notes are added in Edit list, not on the Share screen. | Later | As described |
| 55 | **Phase 6:** New copy not on the canvas: `Add a dish first, then share it.`, `No picks match yet. New ones join automatically.`, the `joins automatically` lines, `Copied`, the Send message, `Shared links`, `Link off`, `Your lists fill in as you add dishes.`, `Edit list`, `Note`, `Link on`, `Turn link on`, `All saved`, `updated just now` and similar, `Follow Josie on Final Meal.`, `Step 1 of 4`, `Saved to your list.`, `You’re following Josie.`, `Request sent to Josie.`, `You’re in.`, `Open Final Meal on your phone to choose your five.`, `Log out` on the web, and the places credit line (now Overture). Full list in the Phase 6 plan, Decision 17. | Any time | As written in the plan |
| 56 | **Phase 6:** Link domain. Links say `finalmeal.example` until you buy a domain (changing it is one line); on a local stack they point at `http://localhost:3000`. Opening a link straight into the installed app needs the Apple and Google developer accounts and test builds (Phase 8). Until then the web serves placeholder app-link files, and in Expo Go a link opens the app through an `exp://` address. | Phase 8 | As described |
| 57 | **Phase 6:** Search engines and private accounts: private owners' list pages aren't indexed by search engines. | Any time | As described |
| 58 | **Phase 6:** Before the first share, the link preview on the Share screen shows no `Live` pill (the real address can get a `-2` or a private ending, so it isn't known yet). After sharing it shows the real link with `Live`. | Any time | As described |
| 59 | **Phase 6:** More new copy: the empty-list line and the unknown-list line on the edit screen (a Back button) reuse wording from rows 47 and 55 (`This list isn’t available.` and `No picks match yet.`). | Any time | As described |
| 60 | **Phase 6:** Your own dishes on your shared list show no save bookmark (saving your own pick is meaningless). | Any time | As described |
| 61 | **Phase 6:** The map view of a shared list shows only the Map/List toggle and the map, with no header or note, so the map fills the screen. | Any time | As described |
| 62 | **Phase 6:** On the web, the note and the map-bar text use the lighter cream shade the web boards use, not the plain bone colour. | Any time | As described |
| 63 | **Phase 6:** The web page loads as a visitor, so a turned-off link shows `This list isn’t available.` even to its owner. Turn it back on in the app to see it again (the app's share buttons are hidden while a link is off). | Any time | As described |
| 64 | **Phase 6:** People who are already signed in on the web don't see the join banner, join section or map-bar join prompt. | Any time | As described |
| 65 | **Phase 6:** If a save or follow can't finish right after someone joins on the web, they still land on `You’re in.` and aren't told that the save didn't happen. A notice could be added later. | Later | As described |

## Done

- 2026-12-05: Restaurant data: switched from Foursquare to Overture Maps (no account or token needed). Foursquare's developer terms treated the data as confidential and let Foursquare use our name in marketing; Overture's licences don't.
- 2026-12-05: Domain bought: **finalmeal.app** (registered at Cloudflare, which also runs its DNS). The code still uses the placeholder `finalmeal.example` until Phase 6 (sharing) merges; then Claude swaps it in one change. DNS records for the web pages, app links and sign-in email come in Phase 8, with Claude walking Josie through them in Cloudflare. `.app` names only work over HTTPS (browsers enforce it), which the hosting plan already assumes.
- 2026-10-27: GitHub repo and sign-in (`gh auth login`).
- 2026-10-27: Docker Desktop, Android Studio, the iPhone 17 simulator and the Pixel 10 emulator set up.
- 2026-10-27: Cloud environment set up with the image pre-pull setup script.
- 2026-10-27: Decisions: privacy rules for private members, profile filter style (chip row), placeholder domain and icon, the post-meal diary framing (no "I'm here now", addresses instead of map pins).
