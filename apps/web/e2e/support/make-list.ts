import {
  createCustomPlace,
  addPick,
  searchCities,
  shareList,
} from '../../../../packages/api/src/index';
import { freshPerson } from './accounts';

/** Signs up a fresh person through the real email-code flow and shares an "everything" list with the given text. */
export async function shareHostileList(input: {
  title: string;
  note: string;
  dish: string;
  place: string;
}): Promise<{ slug: string }> {
  const person = await freshPerson('Mallory Test');
  const vancouver = (await searchCities(person.client, 'vancouver')).find(
    (c) => c.country === 'CA',
  )!;
  const place = await createCustomPlace(person.client, {
    name: input.place,
    cityId: vancouver.id,
    address: '3 Test St, Vancouver, BC',
  });
  await addPick(person.client, { placeId: place.id, dishName: input.dish, tier: 'final' });
  const list = await shareList(person.client, {
    filter: { scope: 'everything' },
    title: input.title,
    note: input.note,
  });
  return { slug: list.slug };
}
