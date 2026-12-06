import type { Place, Tag } from '@finalmeal/api';
import {
  addDishReducer,
  chosenTagNames,
  ctaFor,
  draftHasContent,
  initialDraft,
  suggestionLabel,
  tierSubCopy,
} from './add-dish';
import type { AddDishDraft } from './add-dish';

const PLACE: Place = {
  id: 'p1',
  name: 'Marutama Ramen',
  area: 'Bidwell St',
  address: null,
  city: 'Vancouver',
  region: 'BC',
  country: 'CA',
  source: 'overture',
  lat: 49.29,
  lng: -123.13,
  label: 'Bidwell St · Vancouver',
  onMap: true,
};
const RAMEN: Tag = { id: 't1', kind: 'food_type', name: 'Ramen', slug: 'ramen', featured: true };
const VEGAN: Tag = { id: 't2', kind: 'dietary', name: 'Vegan', slug: 'vegan', featured: true };

const draft = (over: Partial<AddDishDraft> = {}): AddDishDraft => ({ ...initialDraft, ...over });

describe('addDishReducer', () => {
  it('starts empty, on the Final Meal', () => {
    expect(initialDraft).toMatchObject({
      place: null,
      dishName: '',
      dishId: null,
      tier: 'final',
      note: '',
      photoUri: null,
      tags: [],
      personalTags: [],
      searchCity: null,
    });
  });

  it('sets the place', () => {
    expect(addDishReducer(draft(), { type: 'setPlace', place: PLACE }).place).toBe(PLACE);
  });

  it('forgets a chosen suggestion when the place changes (dishes belong to a place)', () => {
    const chosen = draft({ place: PLACE, dishName: 'Tonkotsu Ramen', dishId: 'd1' });
    const next = addDishReducer(chosen, { type: 'setPlace', place: { ...PLACE, id: 'p2' } });
    expect(next.dishId).toBeNull();
    expect(next.dishName).toBe('Tonkotsu Ramen');
  });

  it('keeps a chosen suggestion when the same place is set again', () => {
    const chosen = draft({ place: PLACE, dishName: 'Tonkotsu Ramen', dishId: 'd1' });
    expect(addDishReducer(chosen, { type: 'setPlace', place: PLACE }).dishId).toBe('d1');
  });

  it('typing a dish name clears the chosen suggestion', () => {
    const chosen = draft({ dishName: 'Tonkotsu Ramen', dishId: 'd1' });
    const next = addDishReducer(chosen, { type: 'setDishName', name: 'Tonkotsu Ram' });
    expect(next).toMatchObject({ dishName: 'Tonkotsu Ram', dishId: null });
  });

  it('choosing a suggestion sets the name and the dish id', () => {
    const next = addDishReducer(draft({ dishName: 'tonk' }), {
      type: 'chooseSuggestion',
      suggestion: { id: 'd1', name: 'Tonkotsu Ramen' },
    });
    expect(next).toMatchObject({ dishName: 'Tonkotsu Ramen', dishId: 'd1' });
  });

  it('sets the tier', () => {
    expect(addDishReducer(draft(), { type: 'setTier', tier: 'honorable' }).tier).toBe('honorable');
  });

  it('keeps the note to 280 characters', () => {
    const next = addDishReducer(draft(), { type: 'setNote', note: 'x'.repeat(300) });
    expect(next.note).toHaveLength(280);
  });

  it('sets and clears the photo', () => {
    const set = addDishReducer(draft(), { type: 'setPhoto', uri: 'file:///a.jpg' });
    expect(set.photoUri).toBe('file:///a.jpg');
    expect(addDishReducer(set, { type: 'setPhoto', uri: null }).photoUri).toBeNull();
  });

  it('toggles global tags on and off', () => {
    const on = addDishReducer(draft(), { type: 'toggleTag', tag: RAMEN });
    const both = addDishReducer(on, { type: 'toggleTag', tag: VEGAN });
    expect(both.tags).toEqual([RAMEN, VEGAN]);
    expect(addDishReducer(both, { type: 'toggleTag', tag: RAMEN }).tags).toEqual([VEGAN]);
  });

  it('toggles personal tags by name, ignoring case and extra spaces', () => {
    const on = addDishReducer(draft(), { type: 'togglePersonalTag', name: 'Rainy day' });
    expect(on.personalTags).toEqual(['Rainy day']);
    expect(
      addDishReducer(on, { type: 'togglePersonalTag', name: ' rainy  DAY ' }).personalTags,
    ).toEqual([]);
  });

  it('selects a personal tag once, however often it is added', () => {
    const once = addDishReducer(draft(), { type: 'selectPersonalTag', name: 'Rainy day' });
    const twice = addDishReducer(once, { type: 'selectPersonalTag', name: 'rainy day' });
    expect(twice.personalTags).toEqual(['Rainy day']);
  });

  it('remembers the last city chosen in the flow', () => {
    const city = { id: 'c2', label: 'Tokyo, Japan', point: { lat: 35.68, lng: 139.69 } };
    expect(addDishReducer(draft(), { type: 'setSearchCity', city }).searchCity).toBe(city);
  });
});

describe('ctaFor', () => {
  it('reads Add to Final Meal with room in the five', () => {
    expect(ctaFor(draft({ place: PLACE, dishName: 'Ramen' }), 2)).toEqual({
      label: 'Add to Final Meal',
      disabled: false,
      mode: 'add',
    });
  });

  it('reads Add to Honorable for the runners-up, even with five full', () => {
    expect(ctaFor(draft({ place: PLACE, dishName: 'Ramen', tier: 'honorable' }), 5)).toEqual({
      label: 'Add to Honorable',
      disabled: false,
      mode: 'add',
    });
  });

  it('reads Choose one to replace, and opens Swap, when five are full and Final Meal is chosen', () => {
    expect(ctaFor(draft({ place: PLACE, dishName: 'Ramen' }), 5)).toEqual({
      label: 'Choose one to replace',
      disabled: false,
      mode: 'swap',
    });
  });

  it('is disabled until a restaurant is chosen', () => {
    expect(ctaFor(draft({ dishName: 'Ramen' }), 0).disabled).toBe(true);
  });

  it.each(['', '   '])('is disabled for the dish name %j', (dishName) => {
    expect(ctaFor(draft({ place: PLACE, dishName }), 0).disabled).toBe(true);
  });

  it('still reads Add to Final Meal while the count is unknown', () => {
    expect(ctaFor(draft({ place: PLACE, dishName: 'Ramen' }), null).label).toBe(
      'Add to Final Meal',
    );
  });
});

describe('copy helpers', () => {
  it('labels a suggestion with its pick count', () => {
    expect(suggestionLabel({ name: 'Tonkotsu Ramen', pickCount: 14 })).toBe(
      'Tonkotsu Ramen · 14 picks here',
    );
    expect(suggestionLabel({ name: 'Tonkotsu Ramen', pickCount: 1 })).toBe(
      'Tonkotsu Ramen · 1 pick here',
    );
  });

  it('omits the count when it is 0', () => {
    expect(suggestionLabel({ name: 'Tonkotsu Ramen', pickCount: 0 })).toBe('Tonkotsu Ramen');
  });

  it('says how many of the five are used, or that they are full', () => {
    expect(tierSubCopy(3)).toBe('3 of 5 used.');
    expect(tierSubCopy(5)).toBe('5 of 5 used. You’ll choose one to replace.');
    expect(tierSubCopy(null)).toBeNull();
  });
});

describe('draftHasContent', () => {
  it('is false for an untouched draft, even with the tier or the search city changed', () => {
    expect(draftHasContent(initialDraft)).toBe(false);
    expect(draftHasContent({ ...initialDraft, tier: 'honorable' })).toBe(false);
    expect(
      draftHasContent({
        ...initialDraft,
        searchCity: { id: 'c1', label: 'Vancouver', point: null },
      }),
    ).toBe(false);
  });

  it('is false for a dish name of only spaces', () => {
    expect(draftHasContent({ ...initialDraft, dishName: '   ' })).toBe(false);
  });

  it.each([
    ['a restaurant', { place: PLACE }],
    ['a dish name', { dishName: 'Ramen' }],
    ['a note', { note: 'x' }],
    ['a photo', { photoUri: 'file:///a.jpg' }],
    ['a tag', { tags: [RAMEN] }],
    ['a personal tag', { personalTags: ['Rainy day'] }],
  ] as [string, Partial<AddDishDraft>][])('is true with %s', (_name, patch) => {
    expect(draftHasContent({ ...initialDraft, ...patch })).toBe(true);
  });
});

describe('chosenTagNames', () => {
  const tag = (kind: Tag['kind'], name: string, id = name): Tag => ({ id, kind, name, slug: id, featured: false });

  it('is empty with no tags', () => {
    expect(chosenTagNames(initialDraft)).toEqual([]);
  });

  it('lists food type, then dietary, then personal, each in the order chosen', () => {
    const draft: AddDishDraft = {
      ...initialDraft,
      tags: [tag('dietary', 'Vegan'), tag('food_type', 'Ramen'), tag('dietary', 'Halal'), tag('food_type', 'Noodles')],
      personalTags: ['Rainy day', 'Date night'],
    };
    expect(chosenTagNames(draft)).toEqual(['Ramen', 'Noodles', 'Vegan', 'Halal', 'Rainy day', 'Date night']);
  });

  it('never drops a global tag that is not food type, whatever its kind', () => {
    const draft: AddDishDraft = { ...initialDraft, tags: [tag('personal', 'Odd')] };
    expect(chosenTagNames(draft)).toEqual(['Odd']);
  });

  it('is harmless with duplicates', () => {
    const draft: AddDishDraft = { ...initialDraft, tags: [tag('food_type', 'Ramen')], personalTags: ['Ramen'] };
    expect(chosenTagNames(draft)).toEqual(['Ramen', 'Ramen']);
  });
});
