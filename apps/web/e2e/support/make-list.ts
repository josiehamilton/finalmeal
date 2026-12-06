import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  addPick,
  createCustomPlace,
  createFinalMealClient,
  createMyProfile,
  searchCities,
  sendEmailCode,
  setMyHomeCity,
  shareList,
  verifyEmailCode,
} from '../../../../packages/api/src/index';
import { readLatestCode } from '../../../../packages/api/src/test-support/mailpit';

/** The URL and publishable key `pnpm env:local` wrote for the web app. */
function localEnv(): { url: string; key: string } {
  const values: Record<string, string> = {};
  for (const line of readFileSync(join(__dirname, '../../.env.local'), 'utf8').split('\n')) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match?.[1]) values[match[1]] = match[2] ?? '';
  }
  return { url: values.NEXT_PUBLIC_SUPABASE_URL ?? '', key: values.NEXT_PUBLIC_SUPABASE_KEY ?? '' };
}

const suffix = () => Math.random().toString(16).slice(2, 12);

/** Signs up a fresh person through the real email-code flow and shares an "everything" list with the given text. */
export async function shareHostileList(input: {
  title: string;
  note: string;
  dish: string;
  place: string;
}): Promise<{ slug: string }> {
  const { url, key } = localEnv();
  const client = createFinalMealClient({
    url,
    key,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const email = `user_${suffix()}@example.com`;
  const sentAt = Date.now() - 2000;
  await sendEmailCode(client, email);
  await verifyEmailCode(client, email, await readLatestCode(email, sentAt));
  await createMyProfile(client, { displayName: 'Mallory Test', username: `mal_${suffix()}` });
  const vancouver = (await searchCities(client, 'vancouver')).find((c) => c.country === 'CA')!;
  await setMyHomeCity(client, vancouver.id);
  const place = await createCustomPlace(client, {
    name: input.place,
    cityId: vancouver.id,
    address: '3 Test St, Vancouver, BC',
  });
  await addPick(client, { placeId: place.id, dishName: input.dish, tier: 'final' });
  const list = await shareList(client, {
    filter: { scope: 'everything' },
    title: input.title,
    note: input.note,
  });
  return { slug: list.slug };
}
