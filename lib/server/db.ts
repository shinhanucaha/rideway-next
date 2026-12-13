import { MongoClient, type Collection, type Db } from 'mongodb';
import { activeStatuses, assignedStatuses } from '../shared/rides';
import type { RideDocument } from './models';

declare global {
  var ridewayMongo: MongoClient | undefined;
  var ridewayRides: Promise<Collection<RideDocument>> | undefined;
}

export function database() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Set MONGODB_URI in .env.local.');
  globalThis.ridewayMongo ??= new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  return globalThis.ridewayMongo.db();
}

export const ridesCollection = 'rideway_rides';

export async function prepareRides(db: Db) {
  const rides = db.collection<RideDocument>(ridesCollection);
  await Promise.all([
    rides.createIndex({ user: 1 }, {
      unique: true,
      name: 'one_active_ride_per_rider',
      partialFilterExpression: { status: { $in: activeStatuses } },
    }),
    rides.createIndex({ captain: 1 }, {
      unique: true,
      name: 'one_active_ride_per_captain',
      partialFilterExpression: { status: { $in: assignedStatuses }, captain: { $type: 'objectId' } },
    }),
    rides.createIndex({ status: 1, vehicleType: 1, _id: -1 }),
  ]);
  return rides;
}

export function rideStore() {
  globalThis.ridewayRides ??= prepareRides(database()).catch((error) => {
    globalThis.ridewayRides = undefined;
    throw error;
  });
  return globalThis.ridewayRides;
}
