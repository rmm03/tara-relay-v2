import type { PlaceFinder, PlaceKind } from '@/application/places'

const NAMES: Record<PlaceKind, string> = { fuel: 'gas station', food: 'restaurant', coffee: 'coffee shop', repair: 'repair shop', hospital: 'hospital', police: 'police station' }

/** Obviously invented, so nobody drives to one. */
export const demoPlaces: PlaceFinder = {
  simulated: true,
  find: async (kind, near) => ({
    near: near === 'me' ? 'your location' : near.name,
    places: [1, 2].map((n) => ({ id: `${kind}-${n}`, name: `Sample ${NAMES[kind]} ${n}`, address: 'Not a real place', phone: null, location: { lat: 0, lng: 0 }, distanceM: n * 800 })),
  }),
}
