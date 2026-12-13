'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import type { Coordinates, RideView } from '@/lib/shared/rides';

const defaultCenter: Coordinates = { lat: 28.6139, lng: 77.209 };

interface RideMapProps {
  ride?: RideView | null;
  ownLocation: Coordinates | null;
}

export default function RideMap({ ride, ownLocation }: RideMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const layerRef = useRef<import('leaflet').LayerGroup | null>(null);

  const captainLocation = ownLocation ?? ride?.captainLocation ?? null;
  const markers: { label: string; color: string; position: Coordinates }[] = [];
  if (ride?.pickupLocation) markers.push({ label: 'P', color: '#16a34a', position: ride.pickupLocation });
  if (ride?.destinationLocation) markers.push({ label: 'D', color: '#dc2626', position: ride.destinationLocation });
  if (captainLocation) markers.push({ label: 'C', color: '#2563eb', position: captainLocation });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!containerRef.current || mapRef.current) return;
      const L = await import('leaflet');
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, { zoomControl: true }).setView(
        [defaultCenter.lat, defaultCenter.lng],
        13,
      );
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
    })();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    (async () => {
      const map = mapRef.current;
      const layer = layerRef.current;
      if (!map || !layer) return;
      const L = await import('leaflet');

      layer.clearLayers();
      if (markers.length === 0) {
        map.setView([defaultCenter.lat, defaultCenter.lng], 13);
        return;
      }

      const bounds = L.latLngBounds([]);
      for (const { label, color, position } of markers) {
        const icon = L.divIcon({
          className: '',
          html: `<div style="background:${color};color:#fff;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)">${label}</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });
        L.marker([position.lat, position.lng], { icon }).addTo(layer);
        bounds.extend([position.lat, position.lng]);
      }

      if (markers.length === 1) {
        map.setView([markers[0].position.lat, markers[0].position.lng], 14);
      } else {
        map.fitBounds(bounds, { padding: [50, 50] });
      }
    })();
  }, [
    ride?.pickupLocation?.lat,
    ride?.pickupLocation?.lng,
    ride?.destinationLocation?.lat,
    ride?.destinationLocation?.lng,
    captainLocation?.lat,
    captainLocation?.lng,
  ]);

  return (
    <section className="map" aria-label="Ride map">
      <div ref={containerRef} className="map-canvas" style={{ width: '100%', height: '100%', minHeight: '320px' }} />
    </section>
  );
}
