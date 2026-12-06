import { describe, expect, it } from 'vitest';
import { directionsUrl } from './directions';

describe('directionsUrl', () => {
  it('searches for the name, address and city', () => {
    expect(directionsUrl({ name: 'Kin Kao', address: '1 Main St', city: 'Vancouver' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Kin%20Kao%2C%201%20Main%20St%2C%20Vancouver',
    );
  });

  it('leaves out a missing address and encodes hostile text', () => {
    const url = directionsUrl({ name: 'A&B <x>', address: null, city: 'Vancouver' });
    expect(url).toBe(
      'https://www.google.com/maps/search/?api=1&query=A%26B%20%3Cx%3E%2C%20Vancouver',
    );
  });
});
