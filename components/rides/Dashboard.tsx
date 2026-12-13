'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { roles, vehicles, type Role } from '@/lib/shared/roles';
import { activeStatuses, type RideAction, type RideDashboard, type RideStatus, type RideView } from '@/lib/shared/rides';
import { formatFare } from '@/lib/shared/format';
import { useCaptainLocation } from '@/hooks/use-captain-location';
import BookingForm from './BookingForm';
import RideMap from './RideMap';
import SignOut from '@/components/auth/SignOut';
import { RideRequestError, rideRequest } from '@/lib/client/ride-client';

interface DashboardProps {
  role: Role;
  user: { name: string; vehiclePlate?: string };
  riding?: boolean;
}

interface ActiveRideProps {
  ride: RideView;
  captain: boolean;
  busy: boolean;
  onChange: (id: string, action: RideAction, otp?: string) => void;
}

const statuses: Record<RideStatus, string> = {
  pending: 'Looking for a captain',
  accepted: 'Captain assigned',
  ongoing: 'Ride in progress',
  completed: 'Ride completed',
  cancelled: 'Ride cancelled',
};

function TripDetails({ ride }: { ride: RideView }) {
  return <dl className="trip-details">
    <div><dt>Pickup</dt><dd>{ride.pickup}</dd></div>
    <div><dt>Destination</dt><dd>{ride.destination}</dd></div>
    <div><dt>Cash fare{ride.demo ? ' (demo)' : ''}</dt><dd>{formatFare(ride.fare)}</dd></div>
  </dl>;
}

function ActiveRide({ ride, captain, busy, onChange }: ActiveRideProps) {
  const [otp, setOtp] = useState('');
  return <section className="card stack">
    <h2>{statuses[ride.status]}</h2>
    <TripDetails ride={ride} />
    {ride.captain && <p><strong>{ride.captain.name}</strong> · {ride.captain.vehicleColor} {ride.captain.vehicleType && vehicles[ride.captain.vehicleType].label} · {ride.captain.vehiclePlate}</p>}
    {ride.rider && <p>Rider: <strong>{ride.rider.name}</strong></p>}
    {ride.otp && <div className="ride-code">
      <p>Show this code to your captain at pickup</p>
      <strong>{ride.otp}</strong>
    </div>}
    {captain && ride.status === 'accepted' && (
      <form className="stack" onSubmit={(event) => { event.preventDefault(); onChange(ride.id, 'start', otp); }}>
        <label>Rider’s six-digit code<input value={otp} onChange={(event) => setOtp(event.target.value)}
          inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="off" required /></label>
        <button disabled={busy}>Start ride</button>
      </form>
    )}
    {captain && ride.status === 'ongoing' && <button disabled={busy} onClick={() => onChange(ride.id, 'complete')}>Complete ride</button>}
    {!captain && ['pending', 'accepted'].includes(ride.status) && (
      <button disabled={busy} className="button-secondary" onClick={() => onChange(ride.id, 'cancel')}>Cancel ride</button>
    )}
  </section>;
}

export default function Dashboard({ role, user, riding = false }: DashboardProps) {
  const router = useRouter();
  const captain = role === 'captain';
  const roleInfo = roles[role];
  const [data, setData] = useState<RideDashboard | null>(null);
  const [pollError, setPollError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ignored, setIgnored] = useState<string[]>([]);
  const mutation = useRef(0);
  const inFlight = useRef(false);
  const ownLocation = useCaptainLocation(captain);
  const current = data?.ride;
  const active = current && activeStatuses.some((status) => status === current.status);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      const before = mutation.current;
      try {
        const next = await rideRequest<RideDashboard>(`/api/rides?role=${role}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (before === mutation.current && !inFlight.current) setData(next);
        setPollError('');
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof RideRequestError && failure.status === 401) {
          router.replace(roles[role].login);
          return;
        }
        setPollError(failure instanceof Error ? failure.message : 'Could not load rides.');
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 2500);
    }
    poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [role, router]);

  useEffect(() => {
    if (!riding && current?.status === 'ongoing') router.replace(roleInfo.riding);
  }, [current?.status, riding, roleInfo.riding, router]);

  async function mutate(path: string, method: 'POST' | 'PATCH', body: object) {
    if (inFlight.current) return;
    inFlight.current = true;
    mutation.current += 1;
    setBusy(true);
    setActionError('');
    try {
      const ride = await rideRequest<RideView>(path, { method, body });
      setData({ ride, offers: [] });
    } catch (failure) {
      if (failure instanceof RideRequestError && failure.status === 401) router.replace(roleInfo.login);
      else setActionError(failure instanceof Error ? failure.message : 'Could not update the ride.');
    } finally {
      inFlight.current = false;
      mutation.current += 1;
      setBusy(false);
    }
  }

  const change = (id: string, action: RideAction, otp?: string) => mutate(`/api/rides/${id}`, 'PATCH', { action, otp });
  const offers = data?.offers.filter((offer) => !ignored.includes(offer.id)) ?? [];

  return (
    <main className="workspace">
      <header className="workspace-header">
        <Link className="wordmark" href="/">Rideway</Link>
        <SignOut role={role} />
      </header>
      <div className="workspace-grid">
        <div className="stack workspace-sidebar">
          <h1>{captain ? 'Captain dashboard' : 'Your rides'}</h1>
          <p className="muted">{user.name}{captain ? ` · ${user.vehiclePlate}` : ''}</p>
          {pollError && <p role="alert" className="error">{pollError}</p>}
          {actionError && <p role="alert" className="error">{actionError}</p>}
          {!data && !pollError && <p role="status">Loading rides…</p>}
          {active && <ActiveRide key={current.id} ride={current} captain={captain} busy={busy} onChange={change} />}
          {data && riding && !active && <section className="card stack">
            <h2>{current ? statuses[current.status] : 'No active ride'}</h2>
            {current && <TripDetails ride={current} />}
            <Link className="button" href={roleInfo.home}>{captain ? 'Back to dashboard' : 'Book another ride'}</Link>
          </section>}
          {data && !riding && !active && (captain ? (
            <section className="card stack">
              <h2>Available rides</h2>
              {offers.length === 0 && <p className="muted">New requests for your vehicle will appear here.</p>}
              {offers.map((ride) => <article className="offer stack" key={ride.id}>
                <TripDetails ride={ride} />
                <div className="button-row">
                  <button disabled={busy} onClick={() => change(ride.id, 'accept')}>Accept</button>
                  <button disabled={busy} className="button-secondary" onClick={() => setIgnored((list) => [...list, ride.id])}>Ignore</button>
                </div>
              </article>)}
            </section>
          ) : <BookingForm busy={busy} onBook={(body) => mutate('/api/rides', 'POST', body)} />)}
        </div>
        <RideMap ride={active || riding ? current : null} ownLocation={ownLocation} />
      </div>
    </main>
  );
}
