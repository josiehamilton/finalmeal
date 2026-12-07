import type { FinalMealExport } from '@finalmeal/api';

/** A small download, as `exportMyData` returns it. */
export function makeExport(overrides: Partial<FinalMealExport> = {}): FinalMealExport {
  return {
    format: 'final-meal-export',
    version: 1,
    exported_at: '2026-12-07T12:00:00Z',
    profile: {
      username: 'josiehamilton',
      display_name: 'Josie Hamilton',
      bio: null,
      avatar_path: null,
      avatar_url: null,
      home_city: null,
      show_home_city: true,
      visibility: 'public',
      created_at: '2026-10-01T00:00:00Z',
    },
    picks: [],
    personal_tags: [],
    followers: [],
    following: [],
    saves: [],
    shared_lists: [],
    blocked: [],
    notification_settings: {
      push_dethroned: true,
      push_new_followers: true,
      push_saves: true,
      push_friends_finals: true,
    },
    reports_filed: [],
    custom_spots_added: [],
    devices: [],
    ...overrides,
  };
}
