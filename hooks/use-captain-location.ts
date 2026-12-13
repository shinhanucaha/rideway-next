'use client';

import { useEffect, useState } from 'react';
import { rideRequest } from '@/lib/client/ride-client';
import type { Coordinates } from '@/lib/shared/rides';

export function useCaptainLocation(enabled: boolean) {
  const [location, setLocation] = useState<Coordinates | null>(null);
  useEffect(() => {
    if (!enabled || !navigator.geolocation) return;
    const controller = new AbortController();
    let coordinates: Coordinates | undefined;
    function update() {
      if (!coordinates || controller.signal.aborted) return;
      rideRequest('/api/captain/location', {
        method: 'PUT', body: coordinates, signal: controller.signal,
      }).catch(() => {});
    }
    const watch = navigator.geolocation.watchPosition(({ coords }) => {
      const first = !coordinates;
      coordinates = { lat: coords.latitude, lng: coords.longitude };
      setLocation(coordinates);
      if (first) update();
    }, () => {});
    const heartbeat = setInterval(update, 10_000);
    return () => {
      navigator.geolocation.clearWatch(watch);
      clearInterval(heartbeat);
      controller.abort();
    };
  }, [enabled]);
  return location;
}
