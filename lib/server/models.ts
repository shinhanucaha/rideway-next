import type { ObjectId } from 'mongodb';
import type { Coordinates, RideStatus, RouteEstimate } from '../shared/rides';
import type { VehicleType } from '../shared/roles';

export interface RideDocument extends Partial<RouteEstimate> {
  _id: ObjectId;
  user: ObjectId;
  captain?: ObjectId;
  pickup: string;
  destination: string;
  vehicleType?: VehicleType;
  fare: number;
  status: RideStatus;
  otp?: string;
  otpAttempts?: number;
  otpWindowAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  paymentID?: string;
  orderId?: string;
  signature?: string;
}

export interface CaptainLocationDocument {
  _id: ObjectId;
  location: Coordinates;
  updatedAt: Date;
}
