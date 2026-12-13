'use client';

import { GoogleMap, MarkerF, useJsApiLoader } from '@react-google-maps/api';
import type { Coordinates, RideView } from '@/lib/shared/rides';

const mapKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const defaultCenter = { lat: 28.6139, lng: 77.209 };
interface RideMapProps {
  ride?: RideView | null;
  ownLocation: Coordinates | null;
}

function GoogleRideMap({ ride, ownLocation, apiKey }: RideMapProps & { apiKey: string }) {
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey });
  if (loadError) return <MapPlaceholder text="The map could not load." />;
  if (!isLoaded) return <MapPlaceholder text="Loading map…" />;
  const captainLocation = ownLocation ?? ride?.captainLocation;
  const center = captainLocation ?? ride?.pickupLocation ?? defaultCenter;
  const markers: { label: string; position: Coordinates }[] = [];
  if (ride?.pickupLocation) markers.push({ label: 'P', position: ride.pickupLocation });
  if (ride?.destinationLocation) markers.push({ label: 'D', position: ride.destinationLocation });
  if (captainLocation) markers.push({ label: 'C', position: captainLocation });
  return <GoogleMap
    mapContainerClassName="map-canvas"
    center={center}
    zoom={14}
    options={{ streetViewControl: false, mapTypeControl: false, fullscreenControl: false }}
    onLoad={(map) => {
      if (markers.length < 2) return;
      const bounds = new window.google.maps.LatLngBounds();
      for (const { position } of markers) bounds.extend(position);
      map.fitBounds(bounds, 65);
    }}
  >
    {markers.map(({ label, position }) => <MarkerF key={label} position={position} label={label} />)}
  </GoogleMap>;
}

function MapPlaceholder({ text }: { text: string }) {
  return <div className="map-placeholder"><p>{text}</p></div>;
}

export default function RideMap({ ride, ownLocation }: RideMapProps) {
  const enabled = mapKey && !['dummy', 'your_google_maps_api_key'].includes(mapKey);
  return <section className="map" aria-label="Ride map">
    {enabled ? <GoogleRideMap apiKey={mapKey} ride={ride} ownLocation={ownLocation} /> : <MapPlaceholder text="Map unavailable in demo mode." />}
  </section>;
}
