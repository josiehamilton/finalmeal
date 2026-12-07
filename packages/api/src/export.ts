import { listUrl } from '@finalmeal/core';
import type { ListScope } from '@finalmeal/core';
import type { FinalMealClient } from './client';
import { throwIfError } from './errors';
import { PICK_PHOTO_BUCKET } from './picks';
import { AVATAR_BUCKET } from './profile';

interface ExportPlace {
  name: string;
  address: string | null;
  area: string | null;
  city: string;
  region: string | null;
  country: string;
}

export interface ExportPick {
  tier: 'final' | 'honorable';
  slot: number | null;
  dish: string;
  original_dish_name: string;
  place: ExportPlace;
  note: string | null;
  tags: { kind: 'food_type' | 'dietary' | 'personal'; name: string }[];
  photo_path: string | null;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
}

interface ExportSharedList {
  title: string;
  slug: string;
  note: string | null;
  /**
   * The list's filter with tags by name: `scope`, `cities`, `tiers` as stored, plus `food_types`,
   * `dietary` and `personal_tags` (names) when the list filters by them.
   */
  filter: {
    scope: ListScope;
    cities?: string[];
    tiers?: string[];
    food_types?: string[];
    dietary?: string[];
    personal_tags?: string[];
  };
  is_active: boolean;
  created_at: string;
  link: string;
}

/** Everything a person has added, as the download holds it. */
export interface FinalMealExport {
  format: 'final-meal-export';
  version: 1;
  exported_at: string;
  profile: {
    username: string;
    display_name: string;
    bio: string | null;
    avatar_path: string | null;
    avatar_url: string | null;
    home_city: string | null;
    show_home_city: boolean;
    visibility: 'public' | 'private';
    created_at: string;
  };
  picks: ExportPick[];
  personal_tags: string[];
  followers: { username: string; status: 'active' | 'requested'; since: string }[];
  following: { username: string; status: 'active' | 'requested'; since: string }[];
  saves: { dish: string; place: string; saved_at: string }[];
  shared_lists: ExportSharedList[];
  blocked: { username: string; since: string }[];
  notification_settings: {
    push_dethroned: boolean;
    push_new_followers: boolean;
    push_saves: boolean;
    push_friends_finals: boolean;
  };
  reports_filed: {
    target_type: 'pick' | 'profile' | 'list' | 'place';
    reason: string;
    details: string | null;
    status: string;
    created_at: string;
  }[];
  custom_spots_added: { name: string; address: string | null; city: string; created_at: string }[];
  devices: { platform: string; result: string | null; checked_at: string }[];
}

type RawExport = Omit<FinalMealExport, 'profile' | 'picks' | 'shared_lists'> & {
  profile: Omit<FinalMealExport['profile'], 'avatar_url'>;
  picks: Omit<ExportPick, 'photo_url'>[];
  shared_lists: Omit<ExportSharedList, 'link'>[];
};

/**
 * Downloads everything the signed-in person has added, as one object ready to save as JSON. Photo
 * and avatar paths become public URLs, and each shared list gets its full link. At most 5 a day
 * (`export_limit` after that). Needs the person to be signed in.
 */
export async function exportMyData(
  client: FinalMealClient,
  linkOrigin: string,
): Promise<FinalMealExport> {
  const { data, error } = await client.rpc('export_my_data');
  throwIfError(error);
  const raw = data as unknown as RawExport;
  const avatars = client.storage.from(AVATAR_BUCKET);
  const photos = client.storage.from(PICK_PHOTO_BUCKET);
  return {
    ...raw,
    profile: {
      ...raw.profile,
      avatar_url: raw.profile.avatar_path
        ? avatars.getPublicUrl(raw.profile.avatar_path).data.publicUrl
        : null,
    },
    picks: raw.picks.map((pick) => ({
      ...pick,
      photo_url: pick.photo_path ? photos.getPublicUrl(pick.photo_path).data.publicUrl : null,
    })),
    shared_lists: raw.shared_lists.map((list) => ({
      ...list,
      link: listUrl(linkOrigin, list.slug),
    })),
  };
}

/** `final-meal-josiehamilton-2026-12-07.json` (the date is the device's local date). */
export function exportFileName(username: string, now: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `final-meal-${username}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}
