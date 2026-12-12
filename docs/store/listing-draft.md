# Store listings: draft for Josie

**This is a draft for Josie to read, change and approve.** Nothing here has been entered into App Store Connect or the Play Console. It is written in the app's own voice ("Eat where people would eat their last meal."; "Every pin is someone’s favourite dish, not a star rating."). Every character count below was measured with a script, not estimated, and sits next to its limit. Limits are the stores' published ones as of writing; the ones I am less sure of say "(confirm in the console)".

How this is used: [`../ops/stores.md`](../ops/stores.md) lists where each form lives; this page holds the answers. Anything that touches Josie's identity (the review contact's phone number, the seller name) is hers to enter.

**Source of truth for the privacy answers.** Only the live Privacy Policy (`apps/web/src/app/privacy/page.tsx`, shown at `https://finalmeal.app/privacy`) and the code. If the policy changes, change the answers below in the same commit, and the other way round.

## Names, text and limits

**App name (Apple and Google, 30 max)** (10 of 30 characters)

```text
Final Meal
```

**Apple subtitle (30 max)** (21 of 30 characters)

```text
Five dishes. Forever.
```

**Apple promotional text (170 max)** (135 of 170 characters)

```text
Pick the five dishes you’d eat for your final meal. Follow friends, explore a map of favourite dishes, and share your list with a link.
```

Apple's promotional text can be changed any time without a new build.

**Google short description (80 max)** (71 of 80 characters)

```text
Pick your five final-meal dishes, follow friends and find where to eat.
```

**Apple keywords (100 max, commas, no spaces after commas)** (87 of 100 characters)

```text
favourite dishes,food diary,restaurants,foodie,dish map,friends,share list,eat out,last
```

Apple keeps these private. They skip words already in the name and category, and spaces after commas count. "Final Meal" itself is already indexed from the name, so `last` pairs with it for searches such as "last meal".

**Description, both stores (4000 max)** (1381 of 4000 characters)

```text
Eat where people would eat their last meal.

Final Meal is a food diary with one rule: pick the five dishes you’d choose for your final meal. Not a star rating, not a review. Just the dishes you’d never give up, and the places that make them.

YOUR FIVE
Choose five dishes for your Final Meal. When a sixth one wins your heart, swap it in and watch an old favourite step down. Everything else you love goes in your Honorable Mentions, and there’s no limit.

ADD A DISH IN A MINUTE
Find the place, name the dish, and add a photo or a note if you like. It works just as well after you’ve left the restaurant, because Final Meal never needs to know where you are right now. You choose your city.

FOLLOW FRIENDS
See what the people you follow would eat for their last meal. Save dishes you want to try. Find people by name or @username.

EXPLORE THE MAP
Every pin is someone’s favourite dish. Look around your city, filter by food type, and see what people really order.

SHARE BY LINK
Share your five, everything, a city, a food type or a custom mix. Your link stays live as your list changes, and anyone can open it on the web, no account needed.

YOU’RE IN CONTROL
Keep your account public or make it private. Block and report, download your data, or delete your account any time, right in the app.

You must be 13 or older to use Final Meal.

Questions or ideas? hello@finalmeal.app
```

Apple's description cannot be changed without a new version; Google's full description can. Neither store likes pricing or "best" claims; none are used. Section headings are in capitals because the stores show plain text only; Josie can switch them to plain sentences.

**TestFlight beta app description (4000 max)** (254 of 4000 characters)

```text
Thanks for testing Final Meal. Please try the whole loop: sign up, pick your five dishes, add a few Honorable Mentions, follow a friend, look at the map, and share a list by link. Tell us anything that feels off, confusing or slow at hello@finalmeal.app.
```

This is the note testers see in TestFlight (App Store Connect, TestFlight, Test Information). The same screen asks for a feedback email: `hello@finalmeal.app`.

## URLs and contact

| Field | Value |
| --- | --- |
| Support URL (Apple, required) | `https://finalmeal.app/help` |
| Marketing URL (Apple, optional) | `https://finalmeal.app` |
| Privacy Policy URL (both) | `https://finalmeal.app/privacy` |
| Terms of Service (Apple's license agreement field; the default Apple agreement is fine, or link ours) | `https://finalmeal.app/terms` |
| Account deletion web link (Google) | `https://finalmeal.app/delete-account` |
| Contact email (both) | `hello@finalmeal.app` |
| Website (Google) | `https://finalmeal.app` |
| Copyright line (Apple) | `© 2026 Josie Hamilton` (Josie to confirm the name she wants shown, the same as the seller name in Decision P8-2) |
| Apple review contact | Josie's name, phone and email: hers to enter (needed at App Store submission, not for TestFlight) |

## Categories

| Store | Primary | Secondary |
| --- | --- | --- |
| Apple | Food & Drink | Social Networking |
| Google Play | Food & Drink | (Play allows one category, so Food & Drink; add tags such as Social in the console if it offers them, confirm in the console) |

## Age rating

The app has user-generated content (names, photos, notes, bios, dish names and tags), with reporting, blocking and private accounts. It has no messaging between people, no gambling, no violence, no sexual or mature themes, no purchases and no ads. The Terms set a minimum age of 13.

Apple (App Store Connect, App Information, Age Rating; the questions were reorganised in 2025, so check the current console for exact wording):

| Question | Answer | Why |
| --- | --- | --- |
| Violence, sexual content or nudity, profanity or crude humour, horror, medical content | None | The app's own content has none |
| Alcohol, tobacco or drug references | None (the app's own content) | People may name a drink as a dish, but the app does not promote or depict use; if the console asks about user content separately, see below |
| Gambling, contests, simulated gambling, loot boxes | None | None exist |
| User-generated content | Yes | Names, photos, notes, bios, dish names and tags |
| Does the app have ways to report and block? | Yes | `More options` on profiles, picks, spots and lists, and Blocked accounts in Settings |
| Chat or messaging between people | No | Follows, saves and activity only |
| Unrestricted web access | No | Links open the app's own pages |
| Parental controls, age assurance | None | The Terms set a minimum age of 13 |

The profanity or crude humour question should be answered for user-generated content: the app's own content has none, but people can write ordinary swearing in notes, so answer it as the console describes for content that people post, not only for the app's own content.

Expected result: 13+ (confirm in the console). Whatever Apple shows, the Terms' minimum age stays 13.

Google Play (Play Console, Policy and programs, App content, Content rating, an IARC questionnaire; category "social networking" or the closest the console offers):

| Question | Answer | Why |
| --- | --- | --- |
| Violence, sexual content, language, controlled substances, gambling | No | None in the app |
| Can users interact with each other or share content? | Yes | Follows, saved picks, shared lists |
| Does the app share the user's location with other users? | No | The app shows a chosen home city, never a current location |
| Digital purchases | No | None |

Target audience (App content): choose the age groups 13 and over only; the app is not directed at children, so no families programme (confirm in the console). Ads: none. App access: all functions need a sign-in; see "App review access" below.

## Apple App Privacy ("nutrition label")

Source: the Privacy Policy, sections 2 to 6. **Tracking: none.** Final Meal does not use data to track people across other companies' apps and sites, shows no ads, has no advertising ID and no analytics SDK. The "Data Used to Track You" list is empty.

"Linked to you" means linked to the person's account. Every purpose below is **App Functionality**, none is Analytics, Advertising or Marketing.

| Apple data type | Collected? | Linked to you | Used for tracking | Why (policy section) |
| --- | --- | --- | --- | --- |
| Contact info: Email address | Yes | Yes | No | Sign-in (2) |
| Contact info: Name | Yes | Yes | No | Profile and provider sign-in (2) |
| User content: Photos | Yes | Yes | No | Profile photo and dish photos (2) |
| User content: Other user content | Yes | Yes | No | Bio, picks, notes, tags, lists, reports and follows (2) |
| Identifiers: User ID | Yes | Yes | No | Account ID, also on crash reports (3) |
| Identifiers: Device ID | Yes | Yes | No | The push token and the App Attest key ID; the policy says these are the only device identifiers apart from crash reports and server logs (3). Declared because a push token is device-level (confirm in the console that this reading is right) |
| Diagnostics: Crash data | Yes | Yes | No | Crash reports carry the account ID, device model, operating system version and a random install ID, with no email or name (3) |
| Location: Coarse Location | Yes | Yes | No | The home city is kept in the profile, linked to the account, optional, and shown to others by default (2, 5). Purpose: App Functionality (confirm in the console) |
| Location: Precise Location | **No** | n/a | n/a | "Use my current location" asks only for approximate location (Android blocks `ACCESS_FINE_LOCATION`, iPhone defaults to reduced accuracy) and the app rounds it to about 2 km before sending it, only to find the nearest city; it is not kept (4). Apple counts data as collected only if kept longer than needed to answer the request (confirm in the console). |
| Contacts, Health, Financial, Purchases, Browsing history, Search history, Sensitive info, Usage data | No | n/a | n/a | None collected (4) |

**Privacy manifest.** The app's `PrivacyInfo.xcprivacy` (set under `ios.privacyManifests` in `apps/mobile/app.config.ts`) declares the same eight data types as this table, all linked to the account, none used for tracking, all for App Functionality, plus no tracking domains and the required-reason API categories React Native and Expo use. It must change together with this table and the Privacy Policy.

Notes for Josie:

- The app also keeps a copy of what you last saw on the phone for offline use; that stays on the device and is not "collected".
- Our web host's server logs include IP addresses (3). They are not used to identify anyone or for tracking, and Apple's list has no separate IP address type, so they are not listed separately. Mention it if Apple asks.
- Third-party services that handle data for us (Supabase, Vercel, Expo, Resend, Sentry, OpenFreeMap, Apple, Google; policy section 6) are covered by the rows above, not separate declarations.

## Google Play Data safety

Source: the same sections of the Privacy Policy.

**Overall answers**

| Question | Answer |
| --- | --- |
| Does the app collect or share any of the required user data types? | Yes (collects), see below |
| Is all of the user data encrypted in transit? | Yes (HTTPS only) |
| Do you provide a way for users to request that their data is deleted? | Yes: in the app (Settings, Privacy & safety, Delete account, immediate) and on the web at `https://finalmeal.app/delete-account` |
| Is data shared with third parties? | No. Services that process data on Final Meal's behalf (Supabase, Vercel, Expo, Resend, Sentry, OpenFreeMap) are service providers under Google's definition, which is not "sharing" (confirm in the console). Final Meal sells nothing |
| Independent security review | No |
| Families programme | Not applicable (13 and over) |

**Data types**

| Google category and type | Collected | Shared | Required or optional | Purpose |
| --- | --- | --- | --- | --- |
| Personal info: Email address | Yes | No | Required | App functionality, Account management |
| Personal info: Name | Yes | No | Required | App functionality, Account management |
| Personal info: User IDs | Yes | No | Required | App functionality, Account management |
| Photos and videos: Photos | Yes | No | Optional (profile and dish photos) | App functionality |
| App activity: Other user-generated content | Yes | No | Required to use the app (picks, notes, bio, tags, lists, follows, saves) | App functionality |
| App info and performance: Crash logs | Yes | No | Collected automatically when a crash happens, so answer "Required" if the console has no automatic option (confirm in the console) | App functionality |
| Device or other IDs: Device or other IDs (the push token; Android keeps no device-check key) | Yes | No | Optional (the push token only if notifications are allowed) | App functionality |
| Location: Approximate location | Yes, processed ephemerally | No | Optional (the home city can be skipped) | App functionality (confirm in the console). The one-time "Use my current location" lookup sends coordinates rounded to about 2 km, only to find the nearest city, and they are not kept beyond the request; the home city itself is kept in the profile. Precise location is **No**: the Android app blocks `ACCESS_FINE_LOCATION` |
| Contacts, Financial info, Health, Messages, Audio, Files, Calendar, Web browsing | No | n/a | n/a | None collected |

Account deletion declarations: the in-app path, the web link, and what is deleted and what is kept come straight from Privacy Policy section 8 (what stays: reports the person filed, spots they added and dishes they introduced, without their name; other people's reports about them).

## App review access

Both stores ask how a reviewer signs in. Final Meal signs in with an email code, Apple or Google, so a reviewer cannot use a fixed password. **This is a gap that must be decided before App Store and Play public submission** (it does not affect TestFlight or Play internal testing). On a new personal Play account the closed test (12 testers for 14 days) comes before public release, and Google reviews closed tracks, so Data safety, content rating and App access (this) must be ready when the closed test starts, at least 14 days before public release. Supabase's fixed test sign-in codes are for phone numbers only (confirm what Supabase supports), so a fixed code for one email address is not available. Realistic options: (1) reviewers use Sign in with Apple on iPhone and Google on Android with a test account; (2) a reviewer mailbox on `finalmeal.app` (not a real person's email) that Claude reads the code from and hands over at review time; (3) a demo account if Supabase offers a way to do it safely. Claude recommends 1, with 2 as the backup. Josie decides (`docs/needs-from-josie.md`, store reviewer sign-in); see `docs/known-gaps.md` and [`../ops/stores.md`](../ops/stores.md).

## Other store forms

| Store | Form | Answer |
| --- | --- | --- |
| Apple | Export compliance (answered by the build; confirm on the first upload) | Uses encryption: only standard HTTPS and the operating system's own encryption, so it qualifies for the exemption (confirm the wording in the console) |
| Apple | Content rights | Contains only content people add themselves and place data under open licences (Overture Maps, GeoNames, OpenStreetMap through OpenFreeMap); credits are in Settings, About |
| Apple | Sign in with Apple | Offered alongside Google and email, as Apple requires |
| Apple | User-generated content rules (guideline 1.2) | Report (`More options`), block (Blocked accounts), a contact (`hello@finalmeal.app`) and the Terms are in the app and web. The database refuses slurs and hate speech in names, bios, notes, tags and list titles (the word filter, `docs/ops/supabase.md`), and the Terms carry the zero-tolerance line (`No hate speech, slurs or harassment. We remove it and may close the account.`). Ordinary swearing is allowed: Apple allows it in user content alongside filtering, reporting and blocking, and it is reflected in the age rating answers (decided in Part B) |
| Both | Ads | None |
| Both | In-app purchases | None |
| Google | Government, financial and health apps | None of these |

## Screenshots (plan; no images made yet)

The images come from the real app on a phone or simulator once a build exists, on the dark theme, with sample dishes. Placeholder: the app icon and splash are generated placeholders until Josie decides (`CLAUDE.md`), and the stores need the real icon at upload.

| # | Screen | Caption idea |
| --- | --- | --- |
| 1 | Welcome | Eat where people would eat their last meal. |
| 2 | A profile with the five | Your five dishes. Forever. |
| 3 | Add a dish | Find the place. Name the dish. |
| 4 | Discover map with pins and the in-view sheet | Every pin is someone’s favourite dish. |
| 5 | Feed with Following | See what your friends would eat last. |
| 6 | A shared list on the web or in the app | Share a list with a link. |
| 7 | Settings, Privacy & safety | Public or private, your choice. |

Sizes (the stores' current values, confirm in the console):

| Store | Required | Size and format |
| --- | --- | --- |
| Apple iPhone | 1 to 10 screenshots at the 6.9-inch size; Apple scales them for smaller phones. No iPad set is needed (the app does not support iPad) | 1320 × 2868 px (portrait); 1290 × 2796 px is also accepted. PNG or JPEG, no transparency |
| Apple app icon | 1 | 1024 × 1024 px, no transparency or rounded corners |
| Google phone | 2 to 8 screenshots | JPEG or PNG, 16:9 or 9:16, each side between 320 and 3840 px, no side more than twice the other |
| Google app icon | 1 | 512 × 512 px PNG, up to 1 MB |
| Google feature graphic | 1, required | 1024 × 500 px JPEG or PNG |
| Google tablet | Optional | The app is phone-only |

## Before submitting, Josie checks

- The name `Final Meal` is free in App Store Connect and in the Play Console.
- The counts above (they are final unless the text is edited; re-count after any edit with `python3 -c "print(len(open('...').read()))"` on the exact text).
- The copyright line and seller name.
- That the Privacy Policy and Terms are the versions she approved (row 85 in `docs/needs-from-josie.md`), and that a lawyer has seen them before public launch (Decision P8-8).
