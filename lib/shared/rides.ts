import type { VehicleType } from './roles';

export const activeStatuses = ['pending', 'accepted', 'ongoing'] as const;
export const assignedStatuses = ['accepted', 'ongoing'] as const;

export type RideStatus = typeof activeStatuses[number] | 'completed' | 'cancelled';
export type RideAction = 'accept' | 'start' | 'complete' | 'cancel';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface BookingInput {
  pickup: string;
  destination: string;
  vehicleType: VehicleType;
}

export interface RouteEstimate {
  distance: number;
  duration: number;
  pickupLocation: Coordinates | null;
  destinationLocation: Coordinates | null;
  demo: boolean;
}

export interface FareQuote extends RouteEstimate {
  fares: Record<VehicleType, number>;
}

export interface AddressSuggestions {
  addresses: string[];
  demo: boolean;
}

export interface VehicleDetails {
  vehicleType?: VehicleType;
  vehicleColor?: string;
  vehiclePlate?: string;
  vehicleCapacity?: number;
}

export interface PublicProfile extends VehicleDetails {
  name: string;
}

export interface RideView {
  id: string;
  pickup: string;
  destination: string;
  pickupLocation: Coordinates | null;
  destinationLocation: Coordinates | null;
  fare: number;
  distance: number | null;
  duration: number | null;
  demo: boolean;
  vehicleType: VehicleType | null;
  status: RideStatus;
  rider: PublicProfile | null;
  captain: PublicProfile | null;
  captainLocation: Coordinates | null;
  otp?: string;
}

export interface RideDashboard {
  ride: RideView | null;
  offers: RideView[];
}
