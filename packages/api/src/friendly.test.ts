import { describe, expect, it } from 'vitest';
import { ApiError } from './errors';
import { friendlyMessage } from './friendly';

const COPY: Array<[string, string]> = [
  ['invalid_email', 'That doesn’t look like an email address.'],
  ['invalid_code', 'That code didn’t work. Check it and try again.'],
  ['code_expired', 'That code has expired. Tap “Resend code” for a new one.'],
  ['rate_limited', 'Too many tries. Wait a minute and try again.'],
  ['username_taken', 'That handle’s taken. Try another.'],
  ['invalid_username', 'Letters, numbers and underscores, 3–30 characters.'],
  ['timeout', 'Can’t reach the kitchen right now.'],
  ['network', 'Can’t reach the kitchen right now.'],
  ['unknown', 'Something went wrong. Try again.'],
  ['profile_exists', 'Something went wrong. Try again.'],
  ['city_not_found', 'Something went wrong. Try again.'],
  ['profile_not_found', 'Something went wrong. Try again.'],
  ['final_full', 'Your five are full. Choose one to replace.'],
  ['duplicate_pick', 'That dish is already on your list.'],
  ['place_not_found', 'We couldn’t find that spot. Try searching again.'],
  ['invalid_dish_name', 'Give the dish a name (up to 80 characters).'],
  ['invalid_place_name', 'Give the spot a name (up to 80 characters).'],
  ['pick_not_found', 'That pick isn’t there any more.'],
  ['invalid_photo', 'That photo didn’t work. Try another.'],
  ['invalid_slot', 'That spot in your five doesn’t exist.'],
  ['invalid_tag', 'Something went wrong. Try again.'],
  ['address_required', 'Add the street address, or mark it as a food truck or pop-up.'],
  ['invalid_tag_name', 'Tags can be up to 40 characters.'],
  ['custom_place_limit', 'You’ve added a lot of spots today. Try again tomorrow.'],
  ['dish_limit', 'You’ve added a lot of dishes today. Try again tomorrow.'],
  ['too_many_tags', 'Up to 10 tags from the list and 10 of your own.'],
  ['request_not_found', 'That request isn’t there any more.'],
  ['dish_not_found', 'That dish isn’t there any more.'],
  ['profile_unavailable', 'This profile isn’t available.'],
  ['cannot_follow_self', 'Something went wrong. Try again.'],
  ['cannot_block_self', 'Something went wrong. Try again.'],
  ['blocked_words', 'That includes a word we don’t allow on Final Meal.'],
  ['export_limit', 'You’ve downloaded your data a few times today. Try again tomorrow.'],
  ['reauth_required', 'For your safety, enter a new code first.'],
  ['sign_in_failed', 'That didn’t work. Try again, or use your email.'],
  ['invalid_push_token', 'Something went wrong. Try again.'],
  ['list_not_found', 'This list isn’t available.'],
  ['list_limit', 'You’ve made a lot of lists today. Try again tomorrow.'],
  ['invalid_list_title', 'Give the list a name (up to 80 characters).'],
  ['invalid_list_filter', 'Something went wrong. Try again.'],
  ['report_limit', 'You’ve sent a lot of reports today. Try again tomorrow.'],
  ['report_target_unavailable', 'That isn’t available any more.'],
  ['invalid_report', 'Something went wrong. Try again.'],
];

describe('friendlyMessage', () => {
  it.each(COPY)('gives %s its exact copy', (code, copy) => {
    expect(friendlyMessage(new ApiError('raw backend text', code))).toBe(copy);
  });

  it('falls back to the unknown copy for backend codes it does not know', () => {
    expect(friendlyMessage(new ApiError('permission denied', '42501'))).toBe(
      'Something went wrong. Try again.',
    );
    expect(friendlyMessage(new ApiError('no code', ''))).toBe('Something went wrong. Try again.');
  });

  it('treats a raw fetch TypeError as a network failure', () => {
    expect(friendlyMessage(new TypeError('fetch failed'))).toBe(
      'Can’t reach the kitchen right now.',
    );
  });

  it.each(['Network request failed', 'Failed to fetch', 'Load failed', 'fetch failed'])(
    'treats a fetch TypeError (%s) as a network failure',
    (message) => {
      expect(friendlyMessage(new TypeError(message))).toBe('Can’t reach the kitchen right now.');
    },
  );

  it('does not hide a programming TypeError as a network failure', () => {
    expect(friendlyMessage(new TypeError('undefined is not a function'))).toBe(
      'Something went wrong. Try again.',
    );
    expect(
      friendlyMessage(new TypeError("Cannot read properties of undefined (reading 'x')")),
    ).toBe('Something went wrong. Try again.');
  });

  it('treats a raw timeout as a timeout', () => {
    expect(friendlyMessage(new DOMException('timed out', 'TimeoutError'))).toBe(
      'Can’t reach the kitchen right now.',
    );
  });

  it.each([new Error('boom'), 'a string', null, undefined, 42])('never leaks %s', (thrown) => {
    expect(friendlyMessage(thrown)).toBe('Something went wrong. Try again.');
  });
});
