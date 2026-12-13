import { ApiError } from './api';
import { vehicleTypes, vehicles } from '../shared/roles';
import type { AddressSuggestions, Coordinates, FareQuote } from '../shared/rides';

interface GoogleAutocomplete {
  suggestions?: { placePrediction?: { text?: { text?: string } } }[];
}

interface GoogleLocation {
  latLng?: { latitude?: number; longitude?: number };
}

interface GoogleRoutes {
  routes?: { legs?: {
    distanceMeters?: number;
    duration?: string;
    startLocation?: GoogleLocation;
    endLocation?: GoogleLocation;
  }[] }[];
}

const demoKeys = new Set(['', 'dummy', 'your_google_maps_api_key']);
const mapsKey = () => process.env.GOOGLE_MAPS_API?.trim() ?? '';

async function google<Result>(url: string, body: object, fields: string): Promise<Result> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': mapsKey(),
      'X-Goog-FieldMask': fields,
    },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!response?.ok) throw new ApiError(502, 'Google Maps could not complete the request.');
  return response.json();
}

export async function suggestions(input: string): Promise<AddressSuggestions> {
  if (demoKeys.has(mapsKey())) {
    return { demo: true, addresses: ['Central Square', 'Metro Station', 'City Mall'].map((place) => `${input}, ${place}`) };
  }
  const data = await google<GoogleAutocomplete>('https://places.googleapis.com/v1/places:autocomplete', { input }, 'suggestions.placePrediction.text.text');
  const addresses = (data.suggestions ?? []).map(({ placePrediction }) => placePrediction?.text?.text)
    .filter((address): address is string => typeof address === 'string' && address.length > 0);
  return { demo: false, addresses };
}

export async function quote(pickup: string, destination: string): Promise<FareQuote> {
  const demo = demoKeys.has(mapsKey());
  let distance = 5400;
  let duration = 960;
  let pickupLocation: Coordinates | null = null;
  let destinationLocation: Coordinates | null = null;
  if (!demo) {
    const data = await google<GoogleRoutes>('https://routes.googleapis.com/directions/v2:computeRoutes', {
      origin: { address: pickup },
      destination: { address: destination },
      travelMode: 'DRIVE',
    }, 'routes.legs.distanceMeters,routes.legs.duration,routes.legs.startLocation,routes.legs.endLocation');
    const leg = data.routes?.[0]?.legs?.[0];
    if (!leg) throw new ApiError(422, 'Google Maps could not find a driving route between the addresses.');
    distance = leg.distanceMeters ?? 0;
    duration = Number(leg.duration?.replace(/s$/, ''));
    if (!Number.isFinite(duration)) throw new ApiError(502, 'Google Maps returned an incomplete route.');
    const point = (location?: GoogleLocation) => location?.latLng
      ? { lat: location.latLng.latitude ?? 0, lng: location.latLng.longitude ?? 0 }
      : null;
    pickupLocation = point(leg.startLocation);
    destinationLocation = point(leg.endLocation);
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
