# Final Meal

A social food app for iOS, Android and the web. Each person picks the five dishes for their final meal, adds as many Honorable Mentions as they like, follows friends, explores a map and shares live lists by link.

## What you need first

- **Docker Desktop**, running. The local database lives in Docker.
- **Node 22 or newer**, plus **pnpm** (`npm install -g pnpm`).
- **Xcode**, for the iPhone Simulator (the app runs as a development build, see "Development builds on the Mac" below; Expo Go no longer runs it).
- **Android Studio**, for the `Pixel_10` emulator (same: a development build).

The database tool (the Supabase CLI) is not a separate install: `pnpm install` adds the exact version the project uses.

## Get it running

```sh
pnpm bootstrap   # one time: installs everything, starts the local database, writes the local settings
pnpm dev         # starts the website and the mobile app
```

- The website is at http://localhost:3000.
- The phone app's Expo server starts too. Build the app into the Simulator once (see "Development builds on the Mac"); after that `pnpm dev` serves it. (Keyboard shortcuts such as `i` don't work inside `pnpm dev`.)
- The website shows the Final Meal foundation screen with live counts from the local database. The phone app opens on Welcome (sign up or log in with an email code).

## Development builds on the Mac

The app now has its own identity (`app.finalmeal`, link domain `finalmeal.app`) and native modules, so **Expo Go no longer runs it**. Build the app once into the simulator or emulator, then `pnpm dev` serves it as before.

```sh
pnpm --filter @finalmeal/mobile exec expo run:ios       # iPhone Simulator, no Apple account needed
pnpm --filter @finalmeal/mobile exec expo run:android   # Pixel_10 emulator
```

- The first build takes several minutes (it creates the git-ignored `apps/mobile/ios` and `apps/mobile/android` folders). After that, `pnpm dev` and the app reload as usual; rebuild only after adding a native package or changing `app.config.ts`.
- To load the app into a running development build, open `finalmeal://` links, or press `i` / `a` in a standalone `expo start`.
- The pending Phase 3 to 7 device checklists below run on development builds. List links open with `finalmeal://l/<slug>` (`xcrun simctl openurl booted ...`, or `adb shell am start -W -a android.intent.action.VIEW -d ... app.finalmeal`), not `exp://`.
- Config checks that need no Mac: `node scripts/check-prebuild.mjs` (also the CI job `prebuild`) generates the native projects in a throwaway copy and checks the bundle ID, package, associated domain, link filter and that nothing asks for background location.
- Before a production web deploy, set `APPLE_TEAM_ID` and `ANDROID_SHA256_CERT_FINGERPRINTS` (comma list) in the web build environment: the `/.well-known` files are generated at build time, so a build without them publishes placeholder IDs and phones will not open list links in the app.
- `PLAY_CLOUD_PROJECT_NUMBER` (the Google Cloud project number for Play Integrity) is read at build time; until it is set, Android device checks send no token and are recorded as `unsupported`.
- The Apple button stays hidden until `APPLE_SIGN_IN=on` is set at build time (Part B, once the Apple capability and key exist); the Sign in with Apple entitlement is on every iPhone build regardless, because `expo-apple-authentication` adds it by itself.
- Push stays off until `EAS_PROJECT_ID` is set at build time; `APP_VARIANT=preview` or `production` builds refuse a local Supabase URL.

## Try the app

Start the database and the apps first (`pnpm bootstrap` once, then `pnpm dev`). For a clean start, run `pnpm db:reset && pnpm env:local` before you begin. If you reset the database while the app is already signed in, the app notices that the account is gone and returns to Welcome by itself.

**On the iPhone 17 Simulator**

1. Open the Simulator and start the app with the development build (see "Development builds on the Mac": `expo run:ios` the first time, then `pnpm dev` and open the `Final Meal` app).
2. On Welcome, tap Continue with email and enter an address, for example `josie.test+ios@example.com`.
3. Open the local inbox at http://127.0.0.1:54324. The 6-digit code arrives there (nothing is really sent). Type it into the app.
4. Enter your name, pick a handle, search for your home city, and choose a photo from the library (or skip it). You land on the You tab.
5. Close the app and reopen it: you stay signed in. Edit your bio and save, set the profile to Private, log out, then log back in with the same email.

**On the Pixel 10 emulator**

1. Start the `Pixel_10` emulator from Android Studio and install the development build once: `pnpm --filter @finalmeal/mobile exec expo run:android` (the first build takes several minutes). After that, with `pnpm dev` running (it holds the Expo port, 8081), open the installed `Final Meal` app on the emulator and pick the server at `10.0.2.2:8081` from its launcher. To start Expo for the emulator on its own instead, stop `pnpm dev` first (Ctrl+C in its terminal), then run `pnpm --filter @finalmeal/mobile android`. Never start a second Expo server beside `pnpm dev`.
2. If the Pixel asks for "Nearby devices" (local network access) the first time the development build runs, tap Allow. This is for development only; without it the app cannot reach your computer, and Send code waits about 15 seconds, then shows `Can’t reach the kitchen right now.`
3. Follow steps 2 to 5 above with another address, such as `josie.test+android@example.com`.
4. The Android emulator reaches your computer at `10.0.2.2` instead of `127.0.0.1`. The app swaps the address automatically, so nothing needs changing.
5. After pulling changes to `supabase/config.toml` or `supabase/templates/`, run `pnpm db:stop && pnpm db:start`. `pnpm db:reset` reloads the database but not the sign-in settings, so a stack started before the change keeps sending the old email (for example a link with no 6-digit code).

Sign-in codes expire after 10 minutes, and you can ask for a new one every 30 seconds.

**Adding dishes**

1. Sign in as the sample member `josiehamilton@example.com` (code from the local inbox). She has four Final Meal dishes and 13 Honorable Mentions. A brand-new account goes through onboarding instead and adds its first pick there ("Now for the hard part"), landing on "Your Final Meal has begun."
2. Tap **+**. Choose a restaurant (the list starts with popular spots in your home city; tap Change to search another city, or "Can’t find it? Add it" for a spot that isn’t listed: it must be a business the public can visit, with a street address or "No fixed address"). Type the dish: dishes other people picked there are suggested. Add tags, a note and a photo if you like, then save.
3. With five Final Meal dishes, adding another asks which one to replace (Swap); the replaced dish becomes an Honorable Mention.
4. Open any dish on You to edit it, move it up, demote or promote it, get directions, or remove it. Filter You by city or tag with the chips.

**Following, feed and saves (Phase 4)**

1. Sign in as `josiehamilton@example.com` (code from the local inbox). Feed › Following shows Ari's dethroning first (one card), then Pork Gyro and Tonkotsu Ramen. Tap Save on a card: it becomes `Saved`. Feed › Nearby shows Vancouver picks only.
2. Tap the search icon on Feed to open Search (People, Dishes, Spots). On People, search by name or `@handle`, and follow someone. Tap a name to open their profile; tap a dish to open their pick (`On n Final Meals`, Save to try, Unsave).
3. Open `@allimercer`: tap `Follow back`, then look at the followers and following lists. Open `@priyashah` (a private account): the button says `Requested` and the page says `This account is private`.
4. The bell on Feed shows a dot. Activity lists what happened (follows, requests, saves, dethronings) with `Follow back`; `Mark all read` clears the dots. Settings › Notifications has four push switches; push itself starts with the first test build.
5. The Saved tab shows what you saved to try, with chips and long-press to remove.
6. Sign out and sign in as `priyashah@example.com` (also in the local inbox). Activity shows requests from Josie and Sam: approve Josie. Back as Josie, Priya's profile and picks now show.
7. A brand-new account lands on First landing with Nearby picks for its home city; adding a dish from it returns there. After you switch tabs, Feed shows `An empty table.` with Popular people to follow.

**Discover, Search and maps (Phase 5)**

1. Sign in as `josiehamilton@example.com`. The Discover tab opens on Vancouver: a dark map with skull pins (one per spot) and bone dots, and a sheet that says `<n> picks near Vancouver`. Pan and zoom and the pins and sheet follow. Tap a pin to see the dishes picked there (the sheet shows who picked them); tap the map to clear it. `List view` lists every dish in view.
2. Chips: `All`, `Final Meals` and `Honorable` are one choice; `Following` is a separate on/off chip. `Filters` has Distance (1–99 km, or Any, measured from the map's centre), food types and dietary tags; `Show <n> picks` applies them and `Reset` clears them. The map never asks for your location: it starts on your home city.
3. Search: the magnifier on Discover finds dishes and spots (a spot moves the map there); the one on Feed has People, Dishes and Spots tabs.
4. Maps also show on You › Map, on other people's profiles and on Saved › Map view; First landing's `See the map` opens Discover.
5. Custom spots added by street address have no pin until `pnpm geocode` runs (it calls the `geocode-places` function once; on a local stack it uses the mock geocoder, so no key or network is needed). Pull Discover and the pin appears. Spots marked "No fixed address" never get a pin. Production geocoding waits for a provider (`docs/needs-from-josie.md`).

**Sharing and the web (Phase 6)**

1. Sign in as `josiehamilton@example.com`. The share icon in the You header (and `Share a list`) opens the Share hub: `Your five`, everything, each city, food type and tag. The cities under `Your picks by city` open the phone's share sheet straight away. `Your five`, `Everything`, a food type or a tag opens Share a list, with its name, the groups and `Copy link` / `Send`. Links are made from the list name (`josies-vancouver`) and stay live: new picks that match join automatically.
2. Open the list on the web: `http://localhost:3000/l/josies-vancouver`. It shows the list, a `Map` view, and a link preview image. Saving, following and `Join free` open a small web sign-up (email, code, name, handle) that finishes the save or follow.
3. Open a link in the app: `xcrun simctl openurl booted "finalmeal://l/josies-vancouver"` on iOS, or `adb shell am start -W -a android.intent.action.VIEW -d "finalmeal://l/josies-vancouver" app.finalmeal` on Android. The owner sees `Edit list` (rename, add a note, turn the link off and on); anyone else can save dishes one by one, `Save all`, or follow the owner.
4. You › Your lists has a `Shared links` section at the top, then the city, food-type and tag cards. Discover › Search finds public lists under `Shared lists`.
5. Outside a local stack, links say `finalmeal.app` (DNS comes in Phase 8). Opening a link straight into the installed app (Universal Links / App Links) comes in Phase 8.

Seeded logins: `josiehamilton@example.com` (public, has followers and saves), `priyashah@example.com` (private, with pending follow requests from Josie and Sam). Others: `arimitchell`, `mikebrennan`, `allimercer`, `devpatel`, `samokafor` at `@example.com`.

### Try trust levels (Phase 7)

New accounts don't move anyone else's counts until they earn trust. To watch it happen (iPhone 17; run `pnpm db:reset </dev/null && pnpm env:local` first, and `pnpm dev`). The device check and Delete account need the Edge Functions served: run `pnpm exec supabase functions serve` too. If Sam doesn't turn trusted in step 3, that is why; serve them and sign in again:

1. Sign in as Josie (`josiehamilton@example.com`, code from the local inbox) and open her Pork Gyro pick: it says `On 2 Final Meals` (Josie and Ari).
2. Sign out and sign in as Sam (`samokafor@example.com`). The device check passes silently on a local stack. Add Pork Gyro at Skewers as a Final Meal. Its pick detail still says `On 2 Final Meals`, and Discover's Skewers card doesn't move, because Sam is new.
3. In Edit profile add a bio. Sam is now trusted: `pnpm mod -- whois @samokafor` shows `trusted` and a `rule` event. Reopen the pick: `On 3 Final Meals`, and Discover's counts move.
4. Run `pnpm mod -- flag @samokafor`: back to 2 everywhere. Run `pnpm mod -- unflag @samokafor`: 3 again.

### Device checklist (Phase 3, pending an idle Mac)

The iPhone run on 2026-11-02 stopped early because the Mac was overloaded (each tap took minutes). Already passed on the iPhone 17: You with the Vancouver filter, the dish suggestion with "· 2 picks here", tags and photo on the Add form, and the duplicate offer ("Make it a Final Meal instead" moved the ramen to #5). Still to run, from a session on the Mac or by hand. Run `pnpm db:reset && pnpm env:local` first, keep one Expo server, and if the app shows old screens, quit it and reopen it (it can serve a cached copy).

**iPhone 17**

1. As `josiehamilton@example.com`, add Khao Soi at Kin Kao (the Main St one) as Final Meal. It goes to Swap: replace #4. #4 becomes Honorable and Khao Soi is #4.
2. On a dish: Move up, Directions, Edit the note, Remove (confirm). While Edit or Swap is saving, swiping back should do nothing.
3. Add a dish at a new spot "Taco Truck" (No fixed address, Vancouver) and another at "Corner Café", `123 Main St`, Vancouver. Add a dish in Tokyo by switching the city.
4. Promote from Swap, and check that a long dish name's strike-through line looks right.
5. Sign up a new email through onboarding: The hard part, Your first pick, Lock it in, then First landing with "4 seats left".
6. With five Final Meal dishes, First landing says "All five seats taken" and offers "Add an Honorable Mention".

**Pixel 10**

7. Repeat checks 1, 3 and 5.
8. Photo failure: start saving a dish with a photo, then cut the network (`adb shell svc wifi disable` and `adb shell svc data disable`). The dish saves without the photo and the notice "Saved without the photo. Add it from the dish any time." shows (on You, or on First landing for a first pick). Turn the network back on with `enable`.
9. Directions open the maps app.

Take a screenshot of every step and tell Claude about anything that looks wrong.

### Device checklist (Phase 4, pending an idle Mac)

Not yet run on a device: the Phase 4 build was checked by the unit, database, API and web tests only. Run `pnpm db:reset && pnpm env:local` first, keep one Expo server, and take a screenshot of every step.

**iPhone 17** (sign in as `josiehamilton@example.com`, code from the local inbox)

1. Feed › Following shows Ari's dethroning first (one card), then Pork Gyro and Tonkotsu Ramen. Save a card and see `Saved`.
2. Nearby shows Vancouver picks only, with no Sam or Priya.
3. Open Mike's Wagyu Beef Don: `On n Final Meals`. Save to try, then Unsave.
4. Open `@allimercer` from a card: `Follow back`, follow, then check the followers and following lists and search.
5. Open `@priyashah`: `Requested` and `This account is private`.
6. The bell dot shows. Activity shows two unread with `Follow back`. Tap `Mark all read`.
7. Settings › Notifications: switch Saves off, leave and come back, and it's still off.
8. Saved shows the four seeded saves. Try each chip, and long-press to remove one.
9. Sign out and sign in as `priyashah@example.com`: approve Josie in Activity. Back as Josie, Priya's profile and pick now show. (Also check that Saved and the Follow buttons show Josie's own state after switching accounts, not the other person's.)
10. Sign up a new user: First landing shows Nearby in Vancouver. Add a dish from it and land back on First landing. Switch tabs, then Feed shows `An empty table.` with Popular people. Follow one of them from there: the feed fills in.

**Pixel 10**

11. Repeat 1, 4, 6 and 10 in the development build, and confirm there is no red error from `expo-notifications` at startup.

Take a screenshot of every step and tell Claude about anything that looks wrong.

### Device checklist (Phase 5, pending an idle Mac)

Not yet run on a device: the Phase 5 build was checked by the unit, database, API and web tests only. Run `pnpm db:reset </dev/null && pnpm env:local` first, keep one Expo server, take a screenshot of every step, and sign in as `josiehamilton@example.com` (code from the local inbox).

**iPhone 17**

1. Discover opens on Vancouver with the dark map, skull pins and bone dots, the legend, and `<n> picks near Vancouver`. Pan and zoom: pins and the sheet follow. The attribution `ⓘ` shows above the sheet and opens in the browser.
2. Tap Kin Kao (the Main St one): the pin grows with its ring and `Kin Kao · <n> lists`; the sheet shows Khao Soi with avatars and the tier counts. Tap the map: it clears.
3. Chips: `Final Meals`, `Honorable`, `Following`. Filters: Sushi + Noodles + Gluten-free, 25 km, then `Show <n> picks`; the Filters dot shows; `Reset`. The slider works in the development build.
4. List view lists every in-view dish; open one.
5. Search from Discover: `ramen` shows Dishes and Spots; tap Marutama and the map flies there. From the Feed's search icon: People (`al`), Dishes, Spots tabs; follow someone.
6. You → Map with a chip; @allimercer → Map; Saved → Map view.
7. Add a custom spot with a street address in Vancouver; it has no pin. Run `pnpm geocode`, pull Discover (pan a little): the pin appears near its address area. A "No fixed address" spot never gets a pin.
8. On a fresh launch (app closed, so no style is cached), turn the Mac's Wi-Fi off and open Discover: `The map didn’t load.` with `Try again`; Wi-Fi back on, `Try again` loads it.
9. Sign in as a new user without a home city (skip it in onboarding): Discover starts at the world view with `Set your home city to start the map there.`; no location prompt appears anywhere.

**Pixel 10**

10. Repeat 1, 2, 3 and 5 in the development build, and confirm the native map renders (pins, the attribution button tinted, not blue, no logo, no location dot) and the slider works.

Extra checks on the maps inside scrolling screens (You, other profiles, Saved):

11. On both phones, open You › Map. Drag the map vertically and horizontally: the map pans and the page stays put. Scroll the page by dragging the header or the chips, and pull down from the header to refresh. Pulling down on the map must not refresh.
12. Pick a chip on the Map tab: the map re-frames to those pins. Pick All: it frames them all again. Do the same on a public profile's Map tab and on Saved's Map view.
13. Sheet-height shifts: each time the in-view sheet changes height (the "Zoom in to see every pick." note appears, or it switches between picks, empty and error), the map is re-padded and the view can shift by half the change. Confirm it is not jarring.
14. Tap a pin near the bottom of the map: the selected-spot sheet is taller than the map's padding, so the pin can sit under it. Confirm it stays visible or decide how to lift it.

Take a screenshot of every step and tell Claude about anything that looks wrong.

### Device checklist (Phase 6, pending an idle Mac)

Not yet run on a device: the Phase 6 build was checked by the unit, database, API and web tests only. Run `pnpm db:reset </dev/null && pnpm env:local` first, then `pnpm dev` (web on 3000, one Expo server), take a screenshot of every step, and sign in as `josiehamilton@example.com` (code from the local inbox).

**iPhone 17**

1. You: the header share icon and `Share a list` open the Share hub with `Your five`, `17 picks · 7 cities`, the city, food-type and tag chips.
2. Tap `Sushi` (or `Your five`): Share a list shows the name, the three groups and the `+ Miku…` line; `Copy link` reads `Copied`; `Send` opens the share sheet. (A city such as `Vancouver` now opens the share sheet straight away and never shows this screen. That tap still makes the `josies-vancouver` list that steps 3 and 4 use, because its default name is `Josie’s Vancouver`.)
3. In the simulator's Safari, open `http://localhost:3000/l/josies-vancouver`: the list, the tag row, `Map` with pins on the dark map, `Save` opens the sign-up sheet.
4. Open the list in the app: `xcrun simctl openurl booted "finalmeal://l/josies-vancouver"`. The owner view shows `Edit list` and `Share`. Edit: rename, add a note, turn the link off; reload Safari: `This list isn’t available.`; turn it back on.
5. Your lists: `Shared links`, the city, food-type and tag cards, a card's Your list with List / Map.
6. Discover → Search `ramen`: `Shared lists` shows `Ramen in Vancouver`; open it.
7. Sign in as Mike (`mikebrennan@example.com`), open Josie's list, `Save all`, then as Josie, Activity shows the save and opens the list.
8. In Safari, join from a list with a new email; then sign in with it in the app: onboarding resumes at Home city.
9. With `Share these` on You → Map (Sushi chip), share a Sushi list.

**Pixel 10**

10. Repeat 1, 2, 3 (Chrome at `http://10.0.2.2:3000/l/josies-vancouver`), 4 (`adb shell am start -W -a android.intent.action.VIEW -d "finalmeal://l/josies-vancouver" app.finalmeal`) and 6, and confirm `Copy link` works.

Take a screenshot of every step and tell Claude about anything that looks wrong.

### Device checklist (Phase 7, pending an idle Mac)

Not yet run on a device: the Phase 7 build was checked by the unit, database, API and web tests only. Run `pnpm db:reset </dev/null && pnpm env:local` first, then `pnpm dev` (web on 3000, one Expo server), take a screenshot of every step, and sign in as `josiehamilton@example.com` (code from the local inbox).

**iPhone 17**

1. (The device check needs the Edge Functions served: `pnpm exec supabase functions serve`.) Trusted-only counts: follow "Try trust levels (Phase 7)" above (Pork Gyro `On 2 Final Meals`, Sam adds it and nothing moves, a bio makes Sam trusted and it reads `On 3 Final Meals`, `flag` takes it back to 2, `unflag` to 3).
2. As Josie, open Ari's profile, `More options`, `Report @arimitchell`, `Spam or fake`, `Send report`: `Thanks for telling us.`; `pnpm mod -- reports` lists it.
3. Ari's profile, `Block @arimitchell`, `Block`: back to the previous screen; Search `ari` finds nothing; Settings, Privacy & safety, `Blocked accounts 1`, `Unblock`.
4. Privacy & safety, `Download my data`: the share sheet offers the JSON file; save it to Files and open it.
5. (Delete account needs the Edge Functions served: `pnpm exec supabase functions serve`.) Sign up a throwaway account in the simulator, add a pick with a photo, then Delete account: code from the local inbox, `Delete my account`, `Delete`, `Your account is deleted.`, Welcome.
6. In Safari, `http://localhost:3000/l/josies-vancouver`: `Report this list` opens the sign-up sheet `Log in to report this list.`
7. `More options` on a pick, `Report this pick` opens the report sheet.
8. After `Send report`, tap `Block` in the done step: the sheet dismisses and the screen goes back cleanly (no stuck overlay).
9. The new `flag`, `block`, `download` and `trash` icons render cleanly.
10. Back is blocked while an account is deleting.

**Pixel 10**

11. Repeat 2, 3, 4 (the Android share sheet saves the JSON file) and 5, and also 9 and 10.
12. The report details field stays above the keyboard (inside the sheet).

**Web**

13. The report dialog and the footer `Report this list` link match the WebDesktop board (and the `Web — report a list` draft board).

Take a screenshot of every step and tell Claude about anything that looks wrong.

### Device checklist (Phase 8, Apple and Google sign-in, pending an idle Mac / Part B)

Needs a development build with the Apple and Google accounts from Part B (the providers enabled on the hosted project and the Google client ids and URL scheme set at build time).

1. iPhone: Welcome shows `Continue with Apple` above `Continue with email`. Apple sheet, a first sign-in: the name step arrives with the first and last name filled in; a later sign-in (same Apple ID) starts the name step blank.
2. Cancelling the Apple sheet does nothing and shows no error.
3. Google: `Continue with Google` opens the chooser; after signing in, a new person lands on the name step, a returning person where they left off.
4. Settings, Account, `Sign-in method` reads `Apple`, `Google` or `Email` to match.
5. Log out, then `Continue with Google` again: the account chooser appears again (it does not sign straight back into the previous account). Do this on Android too.
6. On the name step after a provider sign-up, Back returns to Welcome, not the email step.
7. **Delete an Apple account on iPhone.** Needs a build made with `APPLE_SIGN_IN=on`, an Apple account and the Apple key set (Part B). The Apple sheet appears after `Delete`. Cancelling it keeps the account. Afterwards Apple's "Apps using Apple ID" list no longer shows Final Meal.

### Device checklist (Phase 8a, pending an idle Mac)

Not yet run on a device: Part A of Phase 8 (launch readiness) was checked by the unit, database, API, web and prebuild tests only. Use development builds on the iPhone 17 simulator and the Pixel 10 emulator (see "Development builds on the Mac"). Run `pnpm db:reset </dev/null && pnpm env:local` first, serve the Edge Functions (`pnpm exec supabase functions serve`), take a screenshot of every step, and tell Claude about anything that looks wrong.

1. **The app and its maps.**
   - iPhone: the development build starts (`expo run:ios`, then `pnpm dev`). Pixel: install the development build first with `pnpm --filter @finalmeal/mobile exec expo run:android`, then start.
   - Run the pending Phase 3 to 7 checklists above on the development build.
   - Discover, profile and Saved maps draw natively, with pins announced by VoiceOver (iPhone) and TalkBack (Pixel).
   - iPhone: the map attribution button is tinted, not blue.
   - No location prompt appears anywhere else.
2. **Signed-out links.** Signed out, open a list link (`xcrun simctl openurl booted finalmeal://l/josies-vancouver`; on the Pixel, `adb shell am start -W -a android.intent.action.VIEW -d finalmeal://l/josies-vancouver app.finalmeal`). After signing in you return to the list.
3. **Without accounts.**
   - Welcome shows no Apple or Google button on either device: both the iPhone and the Pixel show only `Continue with email`.
   - iPhone: only `Continue with email`. The Apple button stays hidden until a build is made with `APPLE_SIGN_IN=on` (Part B).
   - Settings shows `Sign-in method Email` and the Support rows (Help & feedback, Terms of Service, Privacy Policy).
   - Tapping the version line opens About, which lists the credits (Places, Cities, Maps) and opens the two legal pages.
4. **Offline.** Turn the network off (airplane mode, or on the Pixel `adb shell svc wifi disable`) and reopen the app: the feed, You and a list you opened before each show `You’re offline. Showing what you saw last.`
5. **Device check on the simulator.** Do nothing: the device check records `unsupported` on the simulator, as expected (on a stack with the `real` verifier; locally the `dev` verifier answers `passed`).
6. **Phase 2 to 7 device leftovers.** `KeyboardAvoider` on a screen with a cutout and a hidden status bar, the splash background colour, and the iOS keyboard easing.
7. **Maestro.** Run the three flows (see "Mobile end-to-end" below) and check each passes.
8. **Home city, "Use my current location".** iPhone shows the approximate-location prompt (precise off by default); the Pixel offers approximate only.

### Device checklist (Easier sharing, pending an idle Mac)

Not yet run on a device: the easier-sharing changes were checked by the unit tests only. Use the iPhone 17 simulator and the Pixel 10 emulator, take a screenshot of every step, and tell Claude about anything that looks wrong.

1. **Add a third pick in a city.** Add picks until a city has three (Final Meals and Honorable Mentions together). The prompt `Your {City} picks` appears once, with `Share your {City} picks` and `Not now`. It shouldn't appear again for that city.
2. **The prompt opens cleanly.** Check that it opens a moment after the Add screen closes, with no flicker or stuck screen (iPhone 17 and Pixel 10).
3. **Share New York from Home in two taps.** Tap the share icon in the Home header, then the New York chip under `Your picks by city`. The phone's share sheet opens with the link.
4. **Share from a city chip on the You tab.** Pick a city chip and tap `Share your {City} picks`. The share sheet opens in one tap.
5. **Share your five.** On the You tab, tap the share icon on the Final Meal section (`Share your Final Meal`). The share sheet opens in one tap.
6. **A long city name.** Add or pick a city with a long name, such as `North Vancouver`, and select it on the You tab (List and Map). `Share your North Vancouver picks` stays on one line and the summary beside it shrinks first; the row reads well.
7. **A stray link can't open the prompt.** In the simulator, run `xcrun simctl openurl booted "finalmeal://share/city-prompt?city=Paris%7CIDF%7CFR&name=Hello"`. Nothing appears, or the screen closes at once, because Paris is not one of your cities.
8. **After logging out.** Log out and sign back in as the same person, then save a pick in a city that already has three or more. The prompt appears again (logging out clears the memory of which cities were offered).

## Mobile end-to-end (Maestro)

Three Maestro flows in `apps/mobile/.maestro/` drive the real app on a development build: `sign-up.yaml` (Welcome, email, code, name, username, city, photo and first pick skipped, then the feed), `add-dish-swap.yaml` (a dish at Marutama, then a swap when the five are full) and `share-open-web.yaml` (share `Your five`, copy the link, open it in the browser). They run on Josie's Mac only, after a clean `pnpm db:reset </dev/null && pnpm env:local`, with `pnpm dev` running (the share flow opens the web at http://localhost:3000; on the Android emulator add `-e WEB_ORIGIN=http://10.0.2.2:3000`) and the Edge Functions served.

```sh
brew install maestro                      # once (see maestro.mobile.dev for other ways)
maestro test apps/mobile/.maestro         # the three flows, on the booted simulator or emulator
maestro test apps/mobile/.maestro/sign-up.yaml   # one flow
```

The flows read the sign-in code from the local inbox. `node scripts/mailpit-code.mjs <email>` prints the newest code for an address (handy by hand too); the flows do the same through `apps/mobile/.maestro/subflows/mailpit-code.js`, because Maestro scripts can't run shell commands. `pnpm test` unit-tests the helper with a fake inbox, so it needs no running Mailpit.

## Everyday commands

| Command | What it does |
|---|---|
| `pnpm dev` | Starts the website and the mobile app. |
| `pnpm db:reset` | Wipes the local database and rebuilds it with the sample people, places and dishes. |
| `pnpm test` | Runs the quick checks (no database needed). |
| `pnpm db:test` | Runs the database tests. |
| `pnpm test:integration` | Runs the API tests against the local database (it must be running, and `pnpm env:local` run). |
| `pnpm test:e2e` | Runs the website end-to-end tests. |
| `pnpm db:stop` | Stops the local database. |

If `pnpm dev` can't reach the database, run `pnpm db:start` first.

The integration tests create real sign-ups and leave those people behind in the local database. Run `pnpm db:reset` after them and before `pnpm db:test` or `pnpm test:e2e`, which expect exactly the sample people.

## Moderation

There is no admin dashboard. `pnpm mod -- <command>` talks to the database directly. It uses the local database by default, or `DATABASE_URL` when set, and prints which host it is talking to. Commands that change data (`flag`, `unflag`, `resolve`, `list-off`, `delete-account --confirm`) refuse a database that isn't on your machine unless you add `--remote` (for example `DATABASE_URL=... pnpm mod -- --remote flag @user`).

| Command | What it does |
|---|---|
| `pnpm mod -- reports [open\|actioned\|dismissed]` | Lists reports (open by default) with who reported what and why. |
| `pnpm mod -- resolve <report-id> actioned\|dismissed` | Closes a report. |
| `pnpm mod -- flag @user [note]` | Flags an account: its picks stop counting, it leaves the map and Search, and it is never suggested. Logged as a trust event. |
| `pnpm mod -- unflag @user [note]` | Clears a flag (back to `new`, re-checked at once). An account that isn't flagged is left alone: it prints `@user isn't flagged (trusted). Nothing changed.` |
| `pnpm mod -- list-off <slug>` | Turns a shared list's link off. |
| `pnpm mod -- trust-refresh` | Re-checks every account against the trust rule (the hourly job does this too). |
| `pnpm mod -- whois @user` | Shows an account's trust level and its last 5 trust events. |
| `pnpm mod -- delete-account <email> [--confirm]` | Without `--confirm`, shows which account the email belongs to (never the email). With it, deletes the account and its files, for emailed deletion requests. See `docs/ops/supabase.md` ("Email deletion requests"). |

An account is also flagged automatically when 3 different trusted people have open reports against it in 30 days. See `docs/ops/supabase.md` ("Reports and moderation").

## Schedules

The database calls `push-dispatch` (every minute) and `geocode-places` (every 5 minutes) itself, and cleans up old queue rows at 03:17 daily. The jobs exist everywhere but only call the functions while two Vault secrets are set, so a local stack stays quiet (and so do tests) until you ask:

| Command | What it does |
|---|---|
| `pnpm schedules -- on` | Turns the calls on (local: the gateway and the service key from `packages/api/.env.test.local`). |
| `pnpm schedules -- off` | Turns them off again. |
| `pnpm schedules -- status` | Says whether each secret is set (never the value) and shows the last 5 runs of each job. |

`on` and `off` refuse a database that isn't on your machine unless you add `--remote` and set `SCHEDULES_PROJECT_URL` and `SCHEDULES_SERVICE_KEY` (for example `DATABASE_URL=... SCHEDULES_PROJECT_URL=... SCHEDULES_SERVICE_KEY=... pnpm schedules -- --remote on`). Serve the functions first (`pnpm exec supabase functions serve`) or the calls fail. Turn the schedules off after trying them. See `docs/ops/supabase.md` ("Schedules").

## Local tools

- **Studio** (browse the database): http://127.0.0.1:54323
- **Email inbox** (sign-in emails land here, nothing is really sent; the `supabase_inbucket_finalmeal` container): http://127.0.0.1:54324. `node scripts/mailpit-code.mjs <email>` prints the newest code for an address.

## More

- Design spec: `docs/superpowers/specs/2026-10-26-final-meal-mvp-design.md`
- Screen designs: https://claude.ai/artifact/EJSWeoSKuhgowyi5jeWzPc
- How the backend moves from your laptop to production: `docs/ops/supabase.md`
