# Places data: switch from Foursquare to Overture Maps

> **For agentic workers:** Use superpowers:subagent-driven-development. Sonnet 5.5 builds each task; Opus 5.5 reviews. Branch `places-overture`, cut from `main` at `cd5864b`. Phase 6 is being built on `phase-6-sharing` at the same time, so keep the diff small and expect a docs merge.

**Why (Josie, 2026-12-05):** Foursquare now hands out its open dataset only through accounts under its Developer Master Terms. Those terms treat the data as confidential, ban merging it and derivative works (§7.5.5, §8), let Foursquare use our name and screenshots in marketing (§15), and require destroying every copy on cancellation (§14). Hugging Face is gated with a similar marketing clause. Overture Maps publishes the same kind of data (including Foursquare's Apache 2.0 rows) with no account, no token and no contract, under CDLA Permissive 2.0, Apache 2.0 and CC0. Josie chose Overture.

**Goal:** `pnpm db:import-places` reads Overture's places theme instead of Foursquare, writes the real Metro Vancouver extract to `supabase/seed/places_vancouver.sql`, and the docs, spec, notices and needs list say so. Nothing in the apps changes except the source name.

**Source facts (Overture docs, read 2026-12-05):**
- Public, no credentials: `s3://overturemaps-us-west-2/release/<release>/theme=places/type=place/*` (GeoParquet). Latest release `2026-11-18.0`; only the last two monthly releases stay online. Releases are listed by the STAC catalog `https://stac.overturemaps.org/`.
- Columns used: `id` (GERS ID, stable across releases), `names.primary`, `geometry` (point; also `bbox.xmin/ymin`), `addresses[1]` (`freeform`, `locality`, `postcode`, `region`, `country`), `taxonomy.hierarchy` / `taxonomy.primary` / `taxonomy.alternates`, `confidence` (0 to 1, existence only), `operating_status` (`open`, `permanently_closed`, …; closed places have confidence 0), `sources[].dataset`.
- `categories` was removed in the September 2026 release; use `taxonomy`. Food is the top level `food_and_drink`.
- Licences by source dataset: Foursquare Apache-2.0; AllThePlaces CC0-1.0; Meta, Microsoft, BrightQuery and the rest CDLA-Permissive-2.0. No OpenStreetMap data, no share-alike.
- Overture describes places as stationary, but the Vancouver data does include 72 `food_truck_stand` places with a usual spot. They are imported like any other place; trucks without one stay custom spots.
- Known quality issues: duplicates, junk, sparse fields. Filter by `confidence`.

**Vancouver data, release 2026-11-18.0 (looked at 2026-12-05 with Josie's OK):** 12,988 `food_and_drink` places in the box, about 1.1 MB as parquet, read in under 5 seconds with no credentials. 99.8% have a locality, 98.6% a street address, 97% a postcode; every row has a country. Confidence: 82% are 0.7 or more, 9% are under 0.5. Only 2 are `permanently_closed` (432 `open`, the rest unknown). Every well-known spot checked is present at 0.77 to 1.0 (Vij's, Kissa Tanto, Phnom Penh, Published on Main, Medina Cafe, Anh and Chi, Hawksworth, Miku, St. Lawrence, Nightingale, Breka, Earnest, Japadog). Under 0.5 the rows are a mix of real but possibly closed places and junk; 0.5 to 0.7 still has some junk ("University of Calgary" as fast food in Delta). 82 pairs share a name within about 50 m (duplicates). Sources (first listed): Meta 9,629, Foursquare 2,069, Microsoft 883, AllThePlaces 246, DAC 82, Uberall 75, others 4. `sources[].license` is filled in (CDLA-Permissive-2.0, Apache-2.0, CC0-1.0), so licences come straight from the data. Regions come as ISO codes (`CA-BC`, 12,509 rows) or `BC` (460). Localities are mostly clean, with a few `VANCOUVER` and `Vancouver, BC`.

**Tooling facts:** DuckDB 2.x rejects the `x -> expr` lambda syntax the old script used; write `lambda x: expr`. When the `AI_AGENT` environment variable is set, DuckDB 2 switches its output to an "agent mode"; the script must run it with `AI_AGENT` removed from the child environment. S3 access works with `CREATE SECRET (TYPE s3, PROVIDER config, REGION 'us-west-2')` and no keys. Homebrew could not install DuckDB on Josie's Mac (its folder belongs to another user), so DuckDB 2.0.1 was installed with DuckDB's official installer into `~/.duckdb/cli/latest/duckdb`; the script finds `duckdb` on the `PATH` first, then that path. The STAC catalog root (`https://stac.overturemaps.org/catalog.json`) has a `latest` field (`2026-11-18.0`).

## Decisions (made on Josie's behalf; report each)

1. **Source name** `fsq` → `overture`, by renaming the enum value (`alter type public.place_source rename value 'fsq' to 'overture'`). No Foursquare rows exist anywhere (the seed extract is empty and production is not set up), so nothing is migrated. Cost if wrong: one more rename migration.
2. **What counts as food:** `taxonomy.hierarchy[1] = 'food_and_drink'` (DuckDB lists are 1-based). Its second level is `restaurant`, `casual_eatery`, `non_alcoholic_beverage_venue` and `alcoholic_beverage_venue`, so restaurants, cafés, bakeries, bars, breweries, wineries and food trucks are all kept, matching Foursquare's "Dining and Drinking". The script stops if the release has no place in that branch inside the box (a renamed taxonomy).
3. **Confidence floor:** `MIN_CONFIDENCE = 0.5` (drops about 9% of Vancouver). People log meals after the fact, so missing a real spot costs more than a stray junk row that only shows when someone types its name. Cost if wrong: junk or missing spots; changing it is one constant.
4. **City and region:** city is `addresses[1].locality`, trimmed; an all-capitals name is title-cased (`VANCOUVER` → `Vancouver`) and a trailing `, <region>` is dropped (`Vancouver, BC` → `Vancouver`). A row without a locality is skipped and counted, as today (0.2% of Vancouver). Region drops the `<country>-` prefix (`CA-BC` → `BC`), matching what custom spots store.
5. **Closed places:** a row with `operating_status = 'permanently_closed'` is imported with `closed_at` = the release date, so search hides it (as with Foursquare's `date_closed`).
6. **Categories:** `category_ids` = `taxonomy.primary` then `taxonomy.alternates` (Overture's snake_case ids); `category_labels` = the same ids made readable (`ramen_restaurant` → `Ramen Restaurant`), primary first, deduplicated.
7. **Attribution:** "Places data © Overture Maps Foundation (overturemaps.org)", plus the licences of the sources actually present in the extract. The generated seed header lists the sources and their counts. Committed notices: `docs/third-party/overture-places-NOTICE.txt` (the Overture line, each source and licence, the Foursquare Apache NOTICE kept because Foursquare rows are included) and the CDLA Permissive 2.0 text next to the existing Apache 2.0 text. The in-app About line stays a Phase 8 gap.
8. **Tools:** the `duckdb` program from Homebrew (already the documented prerequisite) with its `httpfs` and `spatial` extensions. No Python client.

## Tasks

### Task 1: Rename the source (database, API, app)

- Migration `supabase/migrations/20261205090000_place_source_overture.sql`: rename the enum value; comment why.
- Replace `'fsq'` with `'overture'` in `packages/api/src/places.ts` (type), `packages/api/src/database.types.ts` (regenerate with the project's types command, or edit the two enum spots if the stack is down), `apps/mobile/src/lib/directions.ts` (and its comment: "Overture spots use their coordinates"), the tests `packages/api/src/places.test.ts`, `apps/mobile/src/state/add-dish.test.ts`, `apps/mobile/src/test-support/add-dish.tsx`, and the pgTAP files `supabase/tests/database/places.test.sql` and `popular_places.test.sql`.
- Test first: a pgTAP assertion that `enum_range(null::public.place_source)` is `{overture,custom}` fails before the migration and passes after; the existing suites pass with the new value.

### Task 2: Import from Overture (script, fixture, tests)

- Rewrite `scripts/import-places.mjs` around Overture, keeping its shape: the same flags (`--bbox vancouver`, `--upsert --bbox|--all`, `--fixture <csv>`, `--out`, `--release <YYYY-MM-DD.N>` replacing `dt=…`), `DATABASE_URL` only from the environment and scrubbed from errors, a deterministic seed file sorted by `source_id`, upsert by `(source, source_id)`. Drop the token code (`HF_TOKEN`, `--secrets-file`, `buildSecretSql`): nothing secret is needed.
- Newest release: read the STAC catalog root and take the newest release id; `--release` overrides.
- DuckDB extract to CSV, one row per place, columns: `id, name, lat, lng, address, locality, region, postcode, country, taxonomy_primary, taxonomy_alternates (JSON), confidence, operating_status, sources (JSON list of dataset names)`, filtered to `food_and_drink`, the box (by `bbox.xmin/ymin`) and `confidence >= MIN_CONFIDENCE` (closed rows are kept regardless of confidence so they can close an existing row on upsert).
- `toPlace(rec, box)` maps one CSV record as in Decisions 5–6, and skips with the reasons `unusable` / `not food` / `outside` / `low confidence`.
- Replace `scripts/fixtures/fsq-sample.csv` with `scripts/fixtures/overture-sample.csv` (about 20 fictional rows covering: a normal restaurant, quotes and commas in names, accents, no address, a closed place, a non-food place, outside the box, missing locality, missing coordinates, low confidence, alternates, a Foursquare-sourced row and a Meta-sourced row).
- Seed header: Overture attribution, the release, the source datasets with counts and licences, the change notice ("Changes: filtered to food_and_drink places in the box with confidence ≥ N; fields mapped to Final Meal's places table."), and the notice file paths.
- Tests (`scripts/import-places.test.mjs`, rewritten test first): snapshot rows; sort order and determinism; each skip reason and the printed counts; closed rows get the release date; labels are readable and deduplicated; the header lists sources and licences; `buildExtractSql` filters food, box and confidence; argument errors; the database password never appears in output. Watch them fail on the old script first.
- Third-party files: add `docs/third-party/overture-places-NOTICE.txt` and `docs/third-party/CDLA-Permissive-2.0.txt`; keep `fsq-os-places-LICENSE.txt` as the Apache 2.0 text (rename to `apache-2.0.txt` and update references); delete `fsq-os-places-NOTICE.txt` after moving its text into the Overture notice.

### Task 3: Generate the real Vancouver extract (needs Josie's OK to download)

- `pnpm db:import-places -- --bbox vancouver` (DuckDB is installed at `~/.duckdb/cli/latest/duckdb`).
- Check before committing: the counts against the numbers above (about 11,700 kept at 0.5); 20 random rows by eye; the known spots listed above are present. Record the numbers in the ledger.
- `pnpm db:reset`, then the full `pnpm db:test` and `pnpm test`; web e2e counts may change with the new seed (check CI).
- Commit `supabase/seed/places_vancouver.sql` if it is a reasonable size (under about 5 MB); otherwise ask Josie.

### Task 4: Docs

- Spec §2 table, the architecture sketch, the data model row (`overture`/`custom`), §6 Places pipeline (source, attribution, food trucks), and the accounts table (remove the Foursquare portal row).
- `docs/ops/supabase.md` Places section (import script, source, attribution, enum, the new migration); `docs/known-gaps.md` (the extract gap closes; About-screen attribution now names Overture; later: merge duplicate Overture places; refresh monthly because only two releases stay online); README if it mentions the import.
- `docs/needs-from-josie.md`: move item 1 to Done ("Restaurant data: switched to Overture Maps, no account needed"), and add the decisions above as one row.

### Task 5: Review and finish

- Opus 5.5 whole-branch review, one round of fixes, push, confirm CI is green, then ask Josie before merging into `main`.
