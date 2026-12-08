// Imports Overture Maps places (the "places" theme) into public.places.
//
// Usage:
//   node scripts/import-places.mjs --bbox vancouver              write supabase/seed/places_vancouver.sql
//   DATABASE_URL=<url> node scripts/import-places.mjs --upsert --bbox vancouver   upsert Metro Vancouver
//   DATABASE_URL=<url> node scripts/import-places.mjs --upsert --all              upsert every place (production)
//   The target database comes from the DATABASE_URL environment variable only (there is no
//   command-line flag for it, so a connection string with a password never ends up in shell
//   history or the process list). For the local database:
//   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
//   add --fixture <csv> to read a local CSV instead of Overture (tests and CI; no network)
//   other flags: --out <file> (the seed file to write),
//                --release YYYY-MM-DD.N (default: the "latest" release in Overture's STAC catalog)
//                --no-close-missing (with --upsert: skip closing places this release no longer has)
//                --allow-mass-close (with --upsert: close even if over 10% of the box's open places would close)
//   After a successful --upsert of a real release, every overture place inside the same box that
//   the release did not keep (last_seen_release is not this release) is closed with the release's date.
//   pnpm db:import-places -- <the same flags>
//
// Source: Overture Maps Foundation, the places theme, read straight from its public S3 bucket
// (s3://overturemaps-us-west-2/release/<release>/theme=places/type=place/) with DuckDB (the
// `duckdb` command line program: `curl https://install.duckdb.org | sh` or `brew install duckdb`;
// the script looks on the PATH, then in ~/.duckdb/cli/latest/). No account, token or secret is
// needed. Only the last two monthly releases stay online, so re-run it to refresh.
//
// Food filter: taxonomy.hierarchy[1] = 'food_and_drink' (restaurants, cafes, bars, bakeries,
// food trucks and so on), plus the box (by bbox.xmin/ymin) and confidence >= MIN_CONFIDENCE
// (0.5). Places that are permanently closed are kept whatever their confidence, so a re-run
// can close an existing row. If a real run keeps no rows at all, the script stops before
// writing or upserting anything: the taxonomy may have changed. DuckDB 1.3 or newer is
// required (the extract uses `lambda x: expr` syntax).
//
// Mapping to public.places: id (the GERS id) -> source_id (source 'overture'); names.primary ->
// name; addresses[1].locality -> city (trimmed; ALL CAPITALS title-cased; a trailing ", BC"
// dropped); region without its "CA-" country prefix; country; geometry -> location;
// addresses[1].freeform -> address; postcode; taxonomy.primary then taxonomy.alternates ->
// category_ids (deduplicated) and the same ids made readable ("ramen_restaurant" ->
// "Ramen Restaurant") -> category_labels; operating_status 'permanently_closed' -> closed_at =
// the release date. Rows with no id, name, city, a two-letter country or usable coordinates are
// skipped and counted.
//
// Changes: filtered to food_and_drink places in the box with confidence >= 0.5; fields mapped to Final Meal's places table.
// (The same line is written into the header of every generated seed file, which also lists the
// source datasets present, with their licences and counts.)
//
// The seed file is sorted by id and has no timestamps, so regenerating from the same release
// gives the same bytes. Re-running a database import is safe (upsert by source and source_id).
//
// Places data © Overture Maps Foundation (overturemaps.org). Source datasets carry Apache-2.0
// (Foursquare), CC0-1.0 (AllThePlaces) and CDLA-Permissive-2.0 (Meta, Microsoft and others)
// licences. See docs/third-party/overture-places-NOTICE.txt, apache-2.0.txt and
// CDLA-Permissive-2.0.txt.
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const BBOXES = {
  // Metro Vancouver
  vancouver: { minLat: 49.0, maxLat: 49.45, minLng: -123.35, maxLng: -122.5 },
};

export const MIN_CONFIDENCE = 0.5;
const FOOD_TOP_CATEGORY = 'food_and_drink';
const STAC_CATALOG = 'https://stac.overturemaps.org/catalog.json';
const S3_BUCKET = 's3://overturemaps-us-west-2';
const RELEASE_RE = /^\d{4}-\d{2}-\d{2}\.\d+$/;
// Fixture runs never look up a release; closed places get this release's date.
const FIXTURE_RELEASE = '2026-11-18.0';
const DEFAULT_OUT = resolve(root, 'supabase/seed/places_vancouver.sql');
const SEED_BATCH_SIZE = 500;
const DB_BATCH_SIZE = 1000;

// ---------------------------------------------------------------- errors
// The database URL and its password, if any. Anything printed goes through redact() first.
const secrets = [];
const addSecret = (s) => {
  if (s) secrets.push(s);
};

export function redact(text, hidden) {
  let s = String(text);
  for (const h of [hidden].flat()) {
    if (h) s = s.split(h).join('***');
  }
  return s;
}

function fail(message) {
  console.error(`db:import-places: ${redact(message, secrets)}`);
  process.exit(1);
}

// ---------------------------------------------------------------- arguments
function parseArgs(argv) {
  const opts = {
    fixture: null,
    bbox: null,
    all: false,
    upsert: false,
    out: DEFAULT_OUT,
    release: null,
    closeMissing: true,
    allowMassClose: false,
  };
  const value = (i, flag) => argv[i + 1] ?? fail(`${flag} needs a value`);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') continue;
    else if (arg === '--fixture') opts.fixture = resolve(value(i++, arg));
    else if (arg === '--bbox') opts.bbox = value(i++, arg);
    else if (arg === '--all') opts.all = true;
    else if (arg === '--upsert') opts.upsert = true;
    else if (arg === '--out') opts.out = resolve(value(i++, arg));
    else if (arg === '--release') opts.release = value(i++, arg);
    else if (arg === '--no-close-missing') opts.closeMissing = false;
    else if (arg === '--allow-mass-close') opts.allowMassClose = true;
    else fail('unknown argument (see the usage at the top of scripts/import-places.mjs)');
  }
  if (opts.bbox !== null && !BBOXES[opts.bbox]) {
    fail(`unknown --bbox (known: ${Object.keys(BBOXES).join(', ')})`);
  }
  if (opts.bbox !== null && opts.all) fail('use --bbox or --all, not both');
  if (opts.upsert && opts.bbox === null && !opts.all) {
    fail('--upsert needs --bbox vancouver or --all (to say how much to import)');
  }
  if (!opts.upsert && opts.bbox === null) {
    fail('give --bbox vancouver to write the seed file, or --upsert with --bbox/--all');
  }
  if (opts.upsert) {
    const dbUrl = (process.env.DATABASE_URL ?? '').trim();
    if (!dbUrl) {
      fail(
        'DATABASE_URL is not set. Set it to the target database, e.g. for the local one ' +
          'DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres',
      );
    }
    addSecret(dbUrl);
    try {
      addSecret(decodeURIComponent(new URL(dbUrl).password));
      addSecret(new URL(dbUrl).password);
    } catch {
      fail('DATABASE_URL is not a valid connection string');
    }
    opts.dbUrl = dbUrl;
  }
  if (opts.release !== null && !RELEASE_RE.test(opts.release)) {
    fail('--release looks like 2026-11-18.0');
  }
  return opts;
}

// ---------------------------------------------------------------- CSV
// A small streaming RFC 4180 reader: quoted fields may hold commas, doubled quotes and newlines.
class CsvParser {
  rows = [];
  #row = [];
  #field = '';
  #quoted = false;
  #inQuotes = false;
  #quoteSeen = false; // a quote inside a quoted field: either an escaped quote or the end

  push(chunk) {
    for (const ch of chunk) this.#char(ch);
    const rows = this.rows;
    this.rows = [];
    return rows;
  }

  end() {
    this.#inQuotes = false;
    this.#quoteSeen = false;
    this.#endRow();
    const rows = this.rows;
    this.rows = [];
    return rows;
  }

  #char(ch) {
    if (this.#quoteSeen) {
      this.#quoteSeen = false;
      if (ch === '"') {
        this.#field += '"';
        return;
      }
      this.#inQuotes = false;
    }
    if (this.#inQuotes) {
      if (ch === '"') this.#quoteSeen = true;
      else this.#field += ch;
    } else if (ch === '"' && this.#field === '' && !this.#quoted) {
      this.#inQuotes = true;
      this.#quoted = true;
    } else if (ch === ',') {
      this.#endField();
    } else if (ch === '\n') {
      this.#endRow();
    } else if (ch !== '\r') {
      this.#field += ch;
    }
  }

  #endField() {
    this.#row.push(this.#field);
    this.#field = '';
    this.#quoted = false;
  }

  #endRow() {
    if (this.#row.length === 0 && this.#field === '' && !this.#quoted) return; // blank line
    this.#endField();
    this.rows.push(this.#row);
    this.#row = [];
  }
}

export function parseCsv(text) {
  const parser = new CsvParser();
  return [...parser.push(text), ...parser.end()];
}

async function* readCsvRecords(path) {
  const parser = new CsvParser();
  let header = null;
  function* records(rows) {
    for (const row of rows) {
      if (header === null) {
        header = row.map((h) => h.trim());
        const missing = ['id', 'name', 'lat', 'lng', 'country'].filter((c) => !header.includes(c));
        if (missing.length > 0) fail(`${basename(path)} has no ${missing.join(', ')} column`);
      } else {
        yield Object.fromEntries(header.map((h, i) => [h, row[i] ?? '']));
      }
    }
  }
  for await (const chunk of createReadStream(path, { encoding: 'utf8' })) {
    yield* records(parser.push(chunk));
  }
  yield* records(parser.end());
}

// ---------------------------------------------------------------- one record -> one place
const blankToNull = (s) => {
  const t = String(s ?? '').trim();
  return t === '' ? null : t;
};

function jsonList(s) {
  try {
    const v = JSON.parse(s || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x !== '') : [];
  } catch {
    return [];
  }
}

// [{ dataset, license }]; a bare string is a dataset with no stated licence.
function sourceList(s) {
  try {
    const v = JSON.parse(s || '[]');
    if (!Array.isArray(v)) return [];
    return v
      .map((x) =>
        typeof x === 'string'
          ? { dataset: x, license: null }
          : { dataset: blankToNull(x?.dataset), license: blankToNull(x?.license) },
      )
      .filter((x) => x.dataset);
  } catch {
    return [];
  }
}

const inBox = (box, lat, lng) =>
  lat >= box.minLat && lat <= box.maxLat && lng >= box.minLng && lng <= box.maxLng;

const titleCase = (s) =>
  s
    .toLowerCase()
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "VANCOUVER" -> "Vancouver"; "Vancouver, BC" -> "Vancouver" (region given raw or cleaned).
function cleanCity(locality, rawRegion, region) {
  let city = locality.trim();
  for (const r of new Set([rawRegion, region].filter(Boolean))) {
    city = city.replace(new RegExp(`\\s*,\\s*${escapeRe(r)}\\s*$`, 'i'), '');
  }
  city = city.trim();
  const hasLetters = city !== city.toUpperCase() || city !== city.toLowerCase();
  if (hasLetters && (city === city.toUpperCase() || city === city.toLowerCase())) {
    city = titleCase(city);
  }
  return city;
}

// "ramen_restaurant" -> "Ramen Restaurant"; small joining words stay lower case after the first
// word ("breakfast_and_brunch_restaurant" -> "Breakfast and Brunch Restaurant").
const SMALL_WORDS = new Set([
  'and',
  'or',
  'of',
  'the',
  'with',
  'for',
  'a',
  'an',
  'in',
  'on',
  'to',
  'de',
  'la',
  'du',
]);
const readable = (id) =>
  id
    .split('_')
    .filter(Boolean)
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');

// Returns { row } for a place to keep, or
// { skip: 'unusable' | 'not food' | 'outside' | 'low confidence' }.
export function toPlace(rec, box, { releaseDate, release, minConfidence = MIN_CONFIDENCE } = {}) {
  const sourceId = blankToNull(rec.id);
  const name = blankToNull(rec.name);
  const locality = blankToNull(rec.locality);
  const country = (blankToNull(rec.country) ?? '').toUpperCase();
  const lat = rec.lat === '' || rec.lat == null ? NaN : Number(rec.lat);
  const lng = rec.lng === '' || rec.lng == null ? NaN : Number(rec.lng);
  if (
    !sourceId ||
    !name ||
    !locality ||
    !/^[A-Z]{2}$/.test(country) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return { skip: 'unusable' };
  }
  const primary = blankToNull(rec.taxonomy_primary);
  if (!primary) return { skip: 'not food' };
  if (box && !inBox(box, lat, lng)) return { skip: 'outside' };
  const closed = (rec.operating_status ?? '').trim() === 'permanently_closed';
  const confidence = Number(rec.confidence);
  if (!closed && !(confidence >= minConfidence)) return { skip: 'low confidence' };

  const rawRegion = blankToNull(rec.region);
  const region = rawRegion?.replace(new RegExp(`^${country}-`, 'i'), '') || null;
  const city = cleanCity(locality, rawRegion, region);
  if (!city) return { skip: 'unusable' };
  const ids = [...new Set([primary, ...jsonList(rec.taxonomy_alternates)])];
  return {
    row: {
      source_id: sourceId,
      name,
      city,
      region,
      country,
      lat,
      lng,
      address: blankToNull(rec.address),
      postcode: blankToNull(rec.postcode),
      category_ids: ids,
      category_labels: ids.map(readable),
      closed_at: closed ? (releaseDate ?? null) : null,
      sources: sourceList(rec.sources),
      last_seen_release: release ?? null,
    },
  };
}

async function* places(recordStream, box, counts, toPlaceOpts) {
  for await (const rec of recordStream) {
    counts.read++;
    const r = toPlace(rec, box, toPlaceOpts);
    if (r.row) {
      counts.kept++;
      yield r.row;
    } else {
      counts[r.skip]++;
    }
  }
}

function summary(counts) {
  return (
    `${counts.read} rows read: ${counts.kept} kept, ${counts['not food']} not food, ` +
    `${counts.outside} outside the box, ${counts['low confidence']} low confidence, ` +
    `${counts.unusable} unusable.`
  );
}

// ---------------------------------------------------------------- the seed file
const lit = (s) =>
  s === null ? 'null' : `'${String(s).replaceAll('\0', '').replaceAll("'", "''")}'`;
const arr = (a) => (a.length === 0 ? 'array[]::text[]' : `array[${a.map(lit).join(',')}]::text[]`);

function valuesRow(r) {
  return (
    `  (${lit(r.source_id)}, ${lit(r.name)}, ${lit(r.city)}, ${lit(r.region)}, ${lit(r.country)}, ` +
    `${r.lat}, ${r.lng}, ${lit(r.address)}, ${lit(r.postcode)}, ${arr(r.category_ids)}, ` +
    `${arr(r.category_labels)}, ${r.closed_at ? `${lit(r.closed_at)}::date` : 'null::date'})`
  );
}

// closed_at never moves forward on a refresh: keep the earlier date, but reopen when the
// release no longer says closed.
const CLOSED_AT_SET =
  'closed_at = case when excluded.closed_at is null then null else coalesce(public.places.closed_at, excluded.closed_at) end';
const upsertSet = (c) => (c === 'closed_at' ? CLOSED_AT_SET : `${c} = excluded.${c}`);

const UPSERT_COLUMNS = [
  'name',
  'city',
  'region',
  'country',
  'location',
  'address',
  'postcode',
  'category_ids',
  'category_labels',
  'closed_at',
];

// Data-derived text in a `-- ` header line must not be able to start a new SQL line.
const commentSafe = (s) => String(s).replace(/[\x00-\x1f\x7f\u0085\u2028\u2029]+/g, ' ');

// One line per source dataset among the rows: places per dataset (each place once), most first.
function sourceLines(rows) {
  const byDataset = new Map();
  for (const r of rows) {
    for (const d of new Set((r.sources ?? []).map((s) => s.dataset))) {
      const entry = byDataset.get(d) ?? { n: 0, licenses: new Set() };
      entry.n++;
      for (const s of r.sources) if (s.dataset === d && s.license) entry.licenses.add(s.license);
      byDataset.set(d, entry);
    }
  }
  return [...byDataset]
    .sort(([an, a], [bn, b]) => b.n - a.n || (an < bn ? -1 : an > bn ? 1 : 0))
    .map(
      ([d, { n, licenses }]) =>
        `--   ${commentSafe(d)} (${licenses.size ? [...licenses].map(commentSafe).sort().join(', ') : 'licence not stated'}): ${n} ${n === 1 ? 'place' : 'places'}`,
    );
}

export function renderSeedSql(rows, { description, boxName }) {
  const sorted = [...rows].sort((a, b) =>
    a.source_id < b.source_id ? -1 : a.source_id > b.source_id ? 1 : 0,
  );
  const out = [
    `-- Overture Maps places: ${boxName ? `the ${boxName} box, ` : ''}${FOOD_TOP_CATEGORY} places with confidence >= ${MIN_CONFIDENCE}.`,
    '-- Generated by scripts/import-places.mjs; do not edit by hand.',
    `-- Changes: filtered to ${FOOD_TOP_CATEGORY} places in the box with confidence >= ${MIN_CONFIDENCE}; fields mapped to Final Meal's places table.`,
    `-- Source: ${commentSafe(description)}`,
    `-- Rows: ${sorted.length}`,
    ...sourceLines(sorted),
    '--',
    '-- Regenerate (needs the duckdb program; no account or token):',
    `--   pnpm db:import-places -- --bbox ${boxName ?? 'vancouver'}`,
    '--',
    '-- Loaded by supabase/config.toml after seed.sql, which holds the canvas places.',
    '-- Places data © Overture Maps Foundation; see docs/third-party/overture-places-NOTICE.txt.',
    '',
  ];
  for (let i = 0; i < sorted.length; i += SEED_BATCH_SIZE) {
    const batch = sorted.slice(i, i + SEED_BATCH_SIZE);
    out.push(
      'insert into public.places',
      '  (source, source_id, name, city, region, country, location, address, postcode,',
      '   category_ids, category_labels, closed_at)',
      'select',
      "  'overture', v.source_id, v.name, v.city, v.region, v.country,",
      '  extensions.st_setsrid(extensions.st_makepoint(v.lng, v.lat), 4326)::extensions.geography,',
      '  v.address, v.postcode, v.category_ids, v.category_labels, v.closed_at',
      'from (values',
      batch.map(valuesRow).join(',\n'),
      ') as v(source_id, name, city, region, country, lat, lng, address, postcode,',
      '       category_ids, category_labels, closed_at)',
      'where true',
      'on conflict (source, source_id) do update set',
      UPSERT_COLUMNS.map((c) => `  ${upsertSet(c)}`).join(',\n') + ';',
      '',
    );
  }
  return out.join('\n');
}

// ---------------------------------------------------------------- the database
// The statement that upserts one batch of places; $1 is the batch as a JSON array.
export function buildUpsertSql() {
  return `
      insert into public.places
        (source, source_id, name, city, region, country, location, address, postcode,
         category_ids, category_labels, closed_at, last_seen_release)
      select
        'overture', x.source_id, x.name, x.city, x.region, x.country,
        extensions.st_setsrid(extensions.st_makepoint(x.lng, x.lat), 4326)::extensions.geography,
        x.address, x.postcode, x.category_ids, x.category_labels, x.closed_at, x.last_seen_release
      from jsonb_to_recordset($1::text::jsonb) as x(
        source_id text, name text, city text, region text, country text,
        lat double precision, lng double precision, address text, postcode text,
        category_ids text[], category_labels text[], closed_at date, last_seen_release text)
      on conflict (source, source_id) do update set
        ${[...UPSERT_COLUMNS, 'last_seen_release'].map(upsertSet).join(', ')}
      returning (xmax = 0) as inserted`;
}

// The whole world, for --all.
export const WORLD_BOX = { minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 };

// A fixture run never closes anything (its "release" is made up), nor does --no-close-missing.
export function shouldCloseMissing(opts) {
  return Boolean(opts.upsert) && opts.closeMissing !== false && !opts.fixture;
}

// After a successful upsert of a release: close the overture places in the box that the release did
// not keep. Returns the count. The box is { minLat, maxLat, minLng, maxLng }.
export async function closeMissingPlaces(sql, { release, releaseDate, box }) {
  const [{ n }] = await sql`
    select public.mark_missing_places_closed(
      ${release}, ${releaseDate}::date, ${box.minLng}, ${box.minLat}, ${box.maxLng}, ${box.maxLat}) as n`;
  return Number(n);
}

// The upsert of a release and, after it, the close step. `target` = { release, releaseDate, box } where
// box is the --bbox box, or null for --all (the whole world). `sql` is an open connection.
// The close step refuses (throws) when more than 10% of the open places in the box would close,
// unless --allow-mass-close is given; the upserts already done stay.
export async function runUpsert(rowStream, sql, opts, { release, releaseDate, box }) {
  await upsertPlaces(rowStream, sql);
  if (!shouldCloseMissing(opts)) return { closed: null };
  const b = box ?? WORLD_BOX;
  if (!opts.allowMassClose) {
    const [{ open_total: open, would_close: would }] = await sql`
      select * from public.count_missing_places(
        ${release}, ${b.minLng}, ${b.minLat}, ${b.maxLng}, ${b.maxLat})`;
    if (would * 10 > open) {
      throw new Error(
        `Refusing to close ${would} of ${open} places (over 10%). ` +
          'Re-run with --allow-mass-close if this release really dropped them.',
      );
    }
  }
  const closed = await closeMissingPlaces(sql, { release, releaseDate, box: b });
  console.log(`${closed} places no longer in Overture marked closed`);
  return { closed };
}

// `sql` is an open postgres connection (the caller ends it).
export async function upsertPlaces(rowStream, sql) {
  let inserted = 0;
  let updated = 0;
  const upsertSql = buildUpsertSql();
  async function flush(batch) {
    const result = await sql.unsafe(upsertSql, [JSON.stringify(batch)]);
    for (const r of result) {
      if (r.inserted) inserted++;
      else updated++;
    }
  }
  try {
    let batch = [];
    for await (const row of rowStream) {
      batch.push(row);
      if (batch.length >= DB_BATCH_SIZE) {
        await flush(batch);
        batch = [];
      }
    }
    if (batch.length > 0) await flush(batch);
    const [{ total }] = await sql`select count(*)::int as total from public.places`;
    console.log(`Imported places: ${inserted} new, ${updated} updated. Table now holds ${total}.`);
  } catch (err) {
    fail(`database error: ${err.message}`);
  }
}

// ---------------------------------------------------------------- the real source (DuckDB)
const sqlStr = (s) => `'${String(s).replaceAll("'", "''")}'`;
const placesPath = (release) => `${S3_BUCKET}/release/${release}/theme=places/type=place/*.parquet`;

export function buildExtractSql({ release, bbox, csvPath, minConfidence = MIN_CONFIDENCE }) {
  const where = [
    `taxonomy.hierarchy[1] = ${sqlStr(FOOD_TOP_CATEGORY)}`,
    `(confidence >= ${minConfidence} OR operating_status = 'permanently_closed')`,
  ];
  if (bbox) {
    where.push(
      `bbox.xmin BETWEEN ${bbox.minLng} AND ${bbox.maxLng}`,
      `bbox.ymin BETWEEN ${bbox.minLat} AND ${bbox.maxLat}`,
    );
  }
  return (
    `INSTALL httpfs; LOAD httpfs;\n` +
    `INSTALL spatial; LOAD spatial;\n` +
    `CREATE SECRET (TYPE s3, PROVIDER config, REGION 'us-west-2');\n` +
    `COPY (\n` +
    `  SELECT id, names."primary" AS name, ST_Y(geometry) AS lat, ST_X(geometry) AS lng,\n` +
    `         addresses[1].freeform AS address, addresses[1].locality AS locality,\n` +
    `         addresses[1].region AS region, addresses[1].postcode AS postcode,\n` +
    `         addresses[1].country AS country,\n` +
    `         taxonomy."primary" AS taxonomy_primary,\n` +
    `         to_json(taxonomy.alternates)::VARCHAR AS taxonomy_alternates,\n` +
    `         confidence, operating_status,\n` +
    `         to_json(list_transform(sources, lambda s: {'dataset': s.dataset, 'license': s.license}))::VARCHAR AS sources\n` +
    `  FROM read_parquet(${sqlStr(placesPath(release))})\n` +
    `  WHERE ${where.join('\n    AND ')}\n` +
    `  ORDER BY id\n` +
    `) TO ${sqlStr(csvPath)} (HEADER, FORMAT csv);\n`
  );
}

export function findDuckDb() {
  const onPath = spawnSync('duckdb', ['--version'], { encoding: 'utf8' });
  if (!onPath.error) return 'duckdb';
  const home = join(homedir(), '.duckdb', 'cli', 'latest', 'duckdb');
  return existsSync(home) ? home : null;
}

function runDuckDb(program, script) {
  // DuckDB 2 changes its output when AI_AGENT is set; run it without that variable.
  const env = { ...process.env };
  delete env.AI_AGENT;
  delete env.DATABASE_URL; // the child never needs it
  delete env.CLAUDECODE; // DuckDB 2 also reads this as agent mode
  const r = spawnSync(program, ['-bail'], {
    input: script,
    encoding: 'utf8',
    env,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) fail(`could not run DuckDB: ${r.error.message}`);
  if (r.status !== 0) fail(`DuckDB failed:\n${`${r.stderr}${r.stdout}`.slice(0, 2000)}`);
  return r.stdout;
}

// The release id in a STAC catalog's `latest` field, or null when it is missing or malformed.
export function parseLatestRelease(catalog) {
  const latest = catalog?.latest;
  return typeof latest === 'string' && RELEASE_RE.test(latest) ? latest : null;
}

// Why the catalog lookup failed, in words: a timeout is said to be one; any other error
// shows its own message (fetch errors carry no secrets).
export function describeCatalogError(err) {
  const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
  const why = timedOut ? 'timed out after 30 seconds' : `failed: ${err?.message ?? err}`;
  return (
    `the lookup of the Overture catalog (stac.overturemaps.org) ${why}. ` +
    'Check your connection, or pass --release YYYY-MM-DD.N to skip the lookup.'
  );
}

async function latestRelease() {
  let res;
  try {
    res = await fetch(STAC_CATALOG, { signal: AbortSignal.timeout(30_000) });
  } catch (err) {
    fail(describeCatalogError(err));
  }
  if (!res.ok) fail(`could not read the Overture catalog (HTTP ${res.status})`);
  let catalog = null;
  try {
    catalog = await res.json();
  } catch {
    // handled below
  }
  const latest = parseLatestRelease(catalog);
  if (!latest) fail('the Overture catalog has no usable "latest" release');
  return latest;
}

// Extracts the food_and_drink places (inside the box, if any) to a CSV and returns its path.
async function extractFromOverture(opts, box, workDir) {
  const duckdb = findDuckDb(); // fails early, and without network, if DuckDB is missing
  if (!duckdb) {
    fail(
      'DuckDB is not installed. Install the duckdb command line program: ' +
        '`curl https://install.duckdb.org | sh` (installs to ~/.duckdb/cli/latest) or `brew install duckdb`.',
    );
  }
  const release = opts.release ?? (await latestRelease());
  console.log(`Using release ${release}.`);
  const csvPath = join(workDir, 'places.csv');
  console.log('Reading places from Overture Maps (this can take a minute)…');
  runDuckDb(
    duckdb,
    buildExtractSql({ release, bbox: box, csvPath, minConfidence: MIN_CONFIDENCE }),
  );
  return {
    csvPath,
    release,
    description: `Overture Maps Foundation (overturemaps.org), release ${release}`,
  };
}

// ---------------------------------------------------------------- main
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const box = opts.bbox ? BBOXES[opts.bbox] : null;
  const counts = { read: 0, kept: 0, 'not food': 0, outside: 0, 'low confidence': 0, unusable: 0 };
  const workDir = mkdtempSync(join(tmpdir(), 'import-places-'));
  try {
    let csvPath;
    let description;
    let release = opts.release;
    if (opts.fixture) {
      if (!existsSync(opts.fixture)) fail(`fixture ${opts.fixture} not found`);
      csvPath = opts.fixture;
      description = `fixture ${basename(opts.fixture)}`;
      release ??= FIXTURE_RELEASE;
    } else {
      ({ csvPath, description, release } = await extractFromOverture(opts, box, workDir));
    }
    const toPlaceOpts = {
      releaseDate: release.slice(0, 10),
      release,
      minConfidence: MIN_CONFIDENCE,
    };
    if (!opts.fixture) {
      // Real runs: stop before writing or upserting anything if nothing would be kept.
      const scan = { ...counts };
      const probe = places(readCsvRecords(csvPath), box, scan, toPlaceOpts);
      const any = !(await probe.next()).done;
      await probe.return(); // close the CSV stream
      if (!any) {
        fail(
          `the extract for release ${release} has no food_and_drink places to keep; ` +
            'the Overture taxonomy may have changed. Check the release notes and update this script.',
        );
      }
    }
    const stream = places(readCsvRecords(csvPath), box, counts, toPlaceOpts);

    if (opts.upsert) {
      const { default: postgres } = await import('postgres');
      const sql = postgres(opts.dbUrl, { max: 1, onnotice: () => {} });
      try {
        await runUpsert(stream, sql, opts, {
          release,
          releaseDate: toPlaceOpts.releaseDate,
          box,
        });
      } finally {
        await sql.end();
      }
    } else {
      const byId = new Map();
      for await (const row of stream) byId.set(row.source_id, row);
      const sql = renderSeedSql([...byId.values()], { description, boxName: opts.bbox });
      mkdirSync(dirname(opts.out), { recursive: true });
      await writeFile(opts.out, sql);
      console.log(`Wrote ${byId.size} places to ${opts.out}.`);
    }
    console.log(summary(counts));
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => fail(err.message));
}
