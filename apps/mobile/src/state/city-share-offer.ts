import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Href } from 'expo-router';
import { getMyPicks } from '@finalmeal/api';
import type { Place } from '@finalmeal/api';
import { chipOptions, cityKey } from '@finalmeal/core';
import { getSupabase } from '../lib/supabase';
import { closeAddFlow } from './add-flow-base';

/** A city is offered for sharing once it has this many of the person's picks. */
const OFFER_AT = 3;

/** About as long as the modal takes to slide away. */
const CLOSE_ANIMATION_MS = 350;

const keyFor = (userId: string) => `share-prompted:${userId}`;

export interface CityOffer {
  /** The city as the filter chips key it (`city|region|country`). */
  key: string;
  /** The city's name as the chips show it. */
  name: string;
}

/** The cities already offered to this person on this phone; throws if storage fails. */
async function readOffered(userId: string): Promise<string[]> {
  const raw = await AsyncStorage.getItem(keyFor(userId));
  let parsed: unknown = [];
  try {
    parsed = raw ? JSON.parse(raw) : [];
  } catch {
    // A damaged value counts as nothing offered yet; the next remember overwrites it.
  }
  return Array.isArray(parsed) ? parsed.filter((c): c is string => typeof c === 'string') : [];
}

/** Forgets which cities were offered to this person (sign-out and account deletion). Never throws. */
export async function clearCityOffers(userId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(userId));
  } catch {
    // Nothing more to do; the entry is only a list of city names.
  }
}

/**
 * Decides whether to invite the person to share the city of a pick they just saved: yes once per
 * city, when that city has three or more of their picks and has not been offered. It only looks; call `rememberCityOffer` once the
 * invitation has been opened. Any failure (picks, storage) means no offer; it never throws.
 */
export async function offerCityShare(
  userId: string | undefined,
  place: Place | null | undefined,
): Promise<CityOffer | null> {
  if (!userId || !place) return null;
  try {
    const key = cityKey(place);
    const picks = await getMyPicks(getSupabase());
    const chip = chipOptions(picks).find((o) => o.kind === 'city' && o.value === key);
    if (!chip || chip.count < OFFER_AT) return null;
    if ((await readOffered(userId)).includes(key)) return null;
    return { key, name: chip.label };
  } catch {
    return null;
  }
}

/** Records that the city was offered, so it is offered once per person on this phone. Never throws. */
export async function rememberCityOffer(userId: string, key: string): Promise<void> {
  try {
    const offered = await readOffered(userId);
    if (!offered.includes(key)) {
      await AsyncStorage.setItem(keyFor(userId), JSON.stringify([...offered, key]));
    }
  } catch {
    // The worst case is being offered this city once more.
  }
}

/**
 * Closes the Add flow after a save and, when the saved pick's city has just reached three picks,
 * opens the share invitation on top of the screen Add returned to.
 */
export async function closeAddFlowWithOffer(
  router: { dismissTo: (href: Href) => void; push: (href: Href) => void },
  from: string | undefined,
  userId: string | undefined,
  place: Place | null | undefined,
): Promise<void> {
  // Close first: the lookup can be slow, and the form must not sit there open to a second tap.
  closeAddFlow(router, from);
  const offer = await offerCityShare(userId, place);
  if (!offer || !userId) return;
  // Let the modal finish closing, so the invitation is not presented under it.
  await new Promise<void>((resolve) => setTimeout(resolve, CLOSE_ANIMATION_MS));
  router.push({
    pathname: '/share/city-prompt',
    params: { city: offer.key, name: offer.name },
  } as Href);
  await rememberCityOffer(userId, offer.key);
}
