import { vehicleTypes, vehicles } from '../shared/roles';
import type { AddressSuggestions, Coordinates, FareQuote } from '../shared/rides';

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string;
    street?: string;
    city?: string;
    state?: string;
    country?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface OsrmResponse {
  code?: string;
  routes?: { distance?: number; duration?: number }[];
}

function formatPhotonLabel(feature: PhotonFeature): string {
  const p = feature.properties ?? {};
  const parts = [p.name, p.street, p.city, p.state, p.country].filter(
    (part, idx, arr): part is string => typeof part === 'string' && part.length > 0 && arr.indexOf(part) === idx,
  );
  return parts.join(', ');
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  }).catch(() => null);
  if (!response?.ok) return null;
  return response.json().catch(() => null);
}

async function geocodeAddress(address: string): Promise<Coordinates | null> {
  const data = await fetchJson<PhotonResponse>(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(address)}&limit=1`,
  );
  const coords = data?.features?.[0]?.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  return { lat: coords[1], lng: coords[0] };
}

export async function suggestions(input: string): Promise<AddressSuggestions> {
  const data = await fetchJson<PhotonResponse>(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(input)}&limit=5`,
  );
  const addresses = (data?.features ?? [])
    .map(formatPhotonLabel)
    .filter((label, idx, arr) => label.length > 0 && arr.indexOf(label) === idx);

  if (addresses.length === 0) {
    return { demo: true, addresses: ['Central Square', 'Metro Station', 'City Mall'].map((place) => `${input}, ${place}`) };
  }
  return { demo: false, addresses };
}

export async function quote(pickup: string, destination: string): Promise<FareQuote> {
  let demo = true;
  let distance = 5400;
  let duration = 960;

  const [pickupLocation, destinationLocation] = await Promise.all([
    geocodeAddress(pickup),
    geocodeAddress(destination),
  ]);

  if (pickupLocation && destinationLocation) {
    const osrm = await fetchJson<OsrmResponse>(
      `https://router.project-osrm.org/route/v1/driving/${pickupLocation.lng},${pickupLocation.lat};${destinationLocation.lng},${destinationLocation.lat}?overview=false`,
    );
    const route = osrm?.routes?.[0];
    if (osrm?.code === 'Ok' && typeof route?.distance === 'number' && typeof route?.duration === 'number') {
      distance = Math.round(route.distance);
      duration = Math.round(route.duration);
      demo = false;
    }
  }

  const fares = Object.fromEntries(vehicleTypes.map((type) => {
    const rates = vehicles[type];
    const fare = Math.round(rates.base + distance / 1000 * rates.perKm + duration / 60 * rates.perMinute);
    return [type, fare];
  })) as FareQuote['fares'];

  return { fares, distance, duration, pickupLocation, destinationLocation, demo };
}

export function withinPickupRadius(pickup: Coordinates | null | undefined, location: Coordinates | null | undefined) {
  if (!pickup || !location) return true;
  const radians = Math.PI / 180;
  const latitude = (location.lat - pickup.lat) * radians;
  const longitude = (location.lng - pickup.lng) * radians;
  const a = Math.sin(latitude / 2) ** 2
    + Math.cos(pickup.lat * radians) * Math.cos(location.lat * radians) * Math.sin(longitude / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, a))) <= 2;
}
