'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { vehicles, vehicleTypes, type VehicleType } from '@/lib/shared/roles';
import type { AddressSuggestions, BookingInput, FareQuote } from '@/lib/shared/rides';
import { formatFare } from '@/lib/shared/format';
import { rideRequest } from '@/lib/client/ride-client';

interface AddressFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

interface BookingFormProps {
  onBook: (input: BookingInput) => void;
  busy: boolean;
}

function AddressField({ label, value, onChange }: AddressFieldProps) {
  const id = useId();
  const [suggestions, setSuggestions] = useState<AddressSuggestions | null>(null);
  const [focused, setFocused] = useState(false);
  const [chosen, setChosen] = useState('');
  useEffect(() => {
    if (!focused || value.trim().length < 3 || value === chosen) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const results = await rideRequest<AddressSuggestions>(`/api/maps/suggestions?input=${encodeURIComponent(value)}`, { signal: controller.signal });
        setSuggestions(results);
      } catch {
        if (!controller.signal.aborted) setSuggestions(null);
      }
    }, 250);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [chosen, value, focused]);

  return <div className="address-field" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  }}>
    <label htmlFor={id}>{label}</label>
    <input id={id} autoComplete="off" minLength={3} maxLength={250} required value={value}
      onChange={(event) => { setSuggestions(null); onChange(event.target.value); }}
      onFocus={() => setFocused(true)}
      onKeyDown={(event) => { if (event.key === 'Escape') setFocused(false); }}
    />
    {focused && suggestions && suggestions.addresses.length > 0 && value !== chosen && (
      <div className="suggestion-group">
        <ul className="suggestions" aria-label={`${label} suggestions`}>
          {suggestions.addresses.map((suggestion) => <li key={suggestion}>
            <button type="button" className="button-secondary" onClick={() => {
              setChosen(suggestion);
              setSuggestions(null);
              onChange(suggestion);
            }}>{suggestion}</button>
          </li>)}
        </ul>
        <p className="map-attribution" translate="no">{suggestions.demo ? 'Demo addresses' : 'Google Maps'}</p>
      </div>
    )}
  </div>;
}

export default function BookingForm({ onBook, busy }: BookingFormProps) {
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [quote, setQuote] = useState<FareQuote | null>(null);
  const [type, setType] = useState<VehicleType | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [error, setError] = useState('');

  function updateAddress(setter: (value: string) => void, address: string) {
    setter(address);
    setQuote(null);
    setType(null);
  }

  async function getQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuoting(true);
    setError('');
    try {
      const query = new URLSearchParams({ pickup, destination });
      setQuote(await rideRequest<FareQuote>(`/api/rides/quote?${query}`));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not load fares.');
    } finally {
      setQuoting(false);
    }
  }

  return <section className="card">
    <h2>Find a ride</h2>
    <form className="stack" onSubmit={getQuote}>
      <fieldset className="stack fieldset-reset" disabled={quoting || busy}>
        <AddressField label="Pickup" value={pickup} onChange={(value) => updateAddress(setPickup, value)} />
        <AddressField label="Destination" value={destination} onChange={(value) => updateAddress(setDestination, value)} />
        <button>{quoting ? 'Checking fares…' : 'See fares'}</button>
      </fieldset>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {quote && <div className="stack quote">
      <p className="muted">{(quote.distance / 1000).toFixed(1)} km · {Math.round(quote.duration / 60)} min · <span translate="no">{quote.demo ? 'Demo estimate' : 'Google Maps'}</span></p>
      <fieldset className="fieldset-reset stack" disabled={busy}>
        <legend>Choose a vehicle</legend>
        {vehicleTypes.map((id) => <label className="ride-option" key={id}>
          <span><input type="radio" name="vehicle" value={id} checked={type === id} onChange={() => setType(id)} />{vehicles[id].label}</span>
          <strong>{formatFare(quote.fares[id])}</strong>
        </label>)}
        <button type="button" onClick={() => { if (type) onBook({ pickup, destination, vehicleType: type }); }} disabled={!type}>
          {busy ? 'Requesting…' : 'Confirm ride'}
        </button>
      </fieldset>
    </div>}
  </section>;
}
