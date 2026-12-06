/** A Google Maps search for a place: its name, street address and city, encoded. */
export function directionsUrl(place: {
  name: string;
  address: string | null;
  city: string;
}): string {
  const query = [place.name, place.address, place.city]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
