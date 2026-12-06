import type { SharedListPick, SharedListView } from '@finalmeal/api';
import { describe, expect, it } from 'vitest';
import { imageText, ogContent } from './og';

const view = (title: string): SharedListView =>
  ({
    slug: 'josies-vancouver',
    title,
    pickCount: 8,
    placeCount: 6,
    owner: { username: 'josiehamilton' },
  }) as SharedListView;

const pick = (n: number, tier: 'final' | 'honorable', slot: number | null): SharedListPick =>
  ({
    id: `p${n}`,
    tier,
    slot,
    dish: { id: `d${n}`, name: `Dish ${n}` },
    place: { name: `Place ${n}` },
  }) as SharedListPick;

describe('ogContent', () => {
  const picks = [
    pick(1, 'final', 1),
    pick(2, 'final', 2),
    pick(3, 'honorable', null),
    pick(4, 'honorable', null),
    pick(5, 'honorable', null),
    pick(6, 'honorable', null),
    pick(7, 'honorable', null),
  ];

  it('builds the eyebrow, title, meta and link', () => {
    const c = ogContent(view('Josie’s Vancouver'), picks, 'https://finalmeal.example');
    expect(c.eyebrow).toBe('@josiehamilton shared a list');
    expect(c.title).toBe('Josie’s Vancouver');
    expect(c.meta).toBe('8 picks at 6 spots');
    expect(c.link).toBe('finalmeal.example/l/josies-vancouver');
  });

  it('shows the first five picks, with slot numbers for Final Meals only', () => {
    const c = ogContent(view('x'), picks, 'http://localhost:3000');
    expect(c.rows).toEqual([
      { mark: '1', dish: 'Dish 1', place: 'Place 1' },
      { mark: '2', dish: 'Dish 2', place: 'Place 2' },
      { mark: null, dish: 'Dish 3', place: 'Place 3' },
      { mark: null, dish: 'Dish 4', place: 'Place 4' },
      { mark: null, dish: 'Dish 5', place: 'Place 5' },
    ]);
    expect(c.link).toBe('localhost:3000/l/josies-vancouver');
  });

  it('cuts a long title to 60 characters with an ellipsis', () => {
    const long = 'a'.repeat(80);
    const c = ogContent(view(long), [], 'https://finalmeal.example');
    expect([...c.title]).toHaveLength(60);
    expect(c.title.endsWith('…')).toBe(true);
    expect(ogContent(view('b'.repeat(60)), [], 'https://x.test').title).toBe('b'.repeat(60));
  });

  it('leaves emoji out of the image text, and never ends up empty', () => {
    expect(ogContent(view('Josie’s 🍜 picks'), [], 'https://x.test').title).toBe('Josie’s picks');
    expect(ogContent(view('🍜🍣'), [], 'https://x.test').title).toBe('A shared list');
    expect(imageText('Crème brûlée')).toBe('Crème brûlée');
    expect(imageText('Pad\nThai\t Bar')).toBe('Pad Thai Bar');
  });

  it('leaves out letters the bundled fonts lack, so next/og never fetches a font for them', () => {
    expect(imageText('Ramen 拉麺 Bar')).toBe('Ramen Bar');
    expect(imageText('ส้มตำ Thai')).toBe('Thai');
    expect(imageText('שלום Cafe')).toBe('Cafe');
    expect(imageText('Pho — Hà Nội “best” …')).toBe('Pho — Hà Nội “best” …');
    expect(imageText('★ Pizza → Naples')).toBe('Pizza Naples');
    expect(ogContent(view('拉麺'), [], 'https://x.test').title).toBe('A shared list');
  });

  it('keeps markup in a title as plain text', () => {
    const c = ogContent(view('<script>alert(1)</script>'), [], 'https://x.test');
    expect(c.title).toBe('<script>alert(1)</script>');
  });
});
