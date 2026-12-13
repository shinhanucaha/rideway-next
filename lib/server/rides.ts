import { randomInt } from 'node:crypto';
import { MongoServerError, ObjectId, type Filter } from 'mongodb';
import { activeStatuses, assignedStatuses, type BookingInput, type PublicProfile, type RideAction, type RideDashboard, type RideView, type RouteEstimate } from '../shared/rides';
import { authCollections, type Role } from '../shared/roles';
import type { SessionUser } from './auth';
import type { CaptainLocationDocument, RideDocument } from './models';
import { ApiError, objectId } from './api';
import { database, rideStore } from './db';
import { withinPickupRadius } from './maps';

export function captainLocations() {
  return database().collection<CaptainLocationDocument>('rideway_captain_locations');
}

function recentLocation(id: ObjectId | undefined) {
  if (!id) return null;
  return captainLocations().findOne({
    _id: id,
    updatedAt: { $gte: new Date(Date.now() - 120_000) },
  });
}

async function publicProfile(id: ObjectId | undefined, role: Role) {
  if (!id) return null;
  const profile = await database().collection(authCollections(role).user).findOne<PublicProfile>({ _id: id }, {
    projection: { _id: 0, name: 1, vehicleType: 1, vehicleColor: 1, vehiclePlate: 1, vehicleCapacity: 1 },
  });
  return profile;
}

function rideView(ride: RideDocument, role: Role): Promise<RideView>;
function rideView(ride: RideDocument | null, role: Role): Promise<RideView | null>;
async function rideView(ride: RideDocument | null, role: Role): Promise<RideView | null> {
  if (!ride) return null;
  const showCaptain = role === 'rider' && assignedStatuses.some((status) => status === ride.status);
  const [rider, captain, location] = await Promise.all([
    role === 'captain' && ride.status !== 'pending' ? publicProfile(ride.user, 'rider') : null,
    showCaptain ? publicProfile(ride.captain, 'captain') : null,
    showCaptain ? recentLocation(ride.captain) : null,
  ]);
  return {
    id: String(ride._id),
    pickup: ride.pickup,
    destination: ride.destination,
    pickupLocation: ride.pickupLocation ?? null,
    destinationLocation: ride.destinationLocation ?? null,
    fare: ride.fare,
    distance: ride.distance ?? null,
    duration: ride.duration ?? null,
    demo: ride.demo ?? false,
    vehicleType: ride.vehicleType ?? null,
    status: ride.status,
    rider,
    captain,
    captainLocation: location?.location ?? null,
    ...(role === 'rider' && ride.status === 'accepted' ? { otp: ride.otp } : {}),
  };
}

export async function dashboard(user: SessionUser, role: Role): Promise<RideDashboard> {
  const store = await rideStore();
  const id = objectId(user.id);
  if (role === 'rider') {
    const ride = await store.findOne({ user: id, status: { $in: activeStatuses } })
      ?? await store.findOne({ user: id }, { sort: { _id: -1 } });
    return { ride: await rideView(ride, role), offers: [] };
  }
  const assigned = await store.findOne({ captain: id, status: { $in: assignedStatuses } });
  if (assigned) return { ride: await rideView(assigned, role), offers: [] };

  const [location, latest] = await Promise.all([
    recentLocation(id),
    store.findOne({ captain: id }, { sort: { updatedAt: -1, _id: -1 } }),
  ]);
  if (!user.vehicleType) return { ride: await rideView(latest, role), offers: [] };
  const offers: RideView[] = [];
  const pending = store.find({ status: 'pending', vehicleType: user.vehicleType }).sort({ _id: -1 });
  try {
    for await (const ride of pending) {
      if (!withinPickupRadius(ride.pickupLocation, location?.location)) continue;
      offers.push(await rideView(ride, role));
      if (offers.length === 15) break;
    }
  } finally {
    await pending.close();
  }
  return { ride: await rideView(latest, role), offers };
}

export async function bookRide(fields: BookingInput & RouteEstimate & { fare: number }, user: SessionUser) {
  const rides = await rideStore();
  const ride: RideDocument = {
    ...fields,
    _id: new ObjectId(),
    user: objectId(user.id),
    status: 'pending',
    otp: String(randomInt(100000, 1000000)),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  try {
    await rides.insertOne(ride);
    return rideView(ride, 'rider');
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) throw new ApiError(409, 'You already have an active ride.');
    throw error;
  }
}

export async function changeRide(id: ObjectId, user: SessionUser, role: Role, action: RideAction, otp: unknown) {
  const rides = await rideStore();
  const accountId = objectId(user.id);
  const filter: Filter<RideDocument> = { _id: id };
  const update: Partial<RideDocument> = { updatedAt: new Date() };

  switch (action) {
    case 'accept': {
      if (!user.vehicleType) throw new ApiError(409, 'This ride is no longer available to you.');
      const [candidate, location] = await Promise.all([
        rides.findOne({ _id: id, status: 'pending', vehicleType: user.vehicleType }),
        recentLocation(accountId),
      ]);
      if (!candidate || !withinPickupRadius(candidate.pickupLocation, location?.location)) {
        throw new ApiError(409, 'This ride is no longer available to you.');
      }
      filter.status = 'pending';
      filter.vehicleType = user.vehicleType;
      update.status = 'accepted';
      update.captain = accountId;
      break;
    }
    case 'start': {
      if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) throw new ApiError(400, 'Enter the six-digit ride code.');
      filter.captain = accountId;
      filter.status = 'accepted';
      const windowStart = new Date(Date.now() - 5 * 60_000);
      const eligible: Filter<RideDocument> = {
        ...filter,
        $or: [{ otpAttempts: { $lt: 5 } }, { otpWindowAt: { $not: { $gte: windowStart } } }],
      };
      const started = await rides.findOneAndUpdate({ ...eligible, otp }, {
        $set: { ...update, status: 'ongoing' },
      }, { returnDocument: 'after' });
      if (started) return rideView(started, role);

      const failed = await rides.updateOne(eligible, [{
        $set: {
          otpAttempts: { $cond: [
            { $gte: ['$otpWindowAt', windowStart] },
            { $add: [{ $ifNull: ['$otpAttempts', 0] }, 1] },
            1,
          ] },
          otpWindowAt: { $cond: [{ $gte: ['$otpWindowAt', windowStart] }, '$otpWindowAt', new Date()] },
        },
      }]);
      if (failed.matchedCount) throw new ApiError(400, 'The ride code is incorrect.');
      if (await rides.findOne(filter, { projection: { _id: 1 } })) throw new ApiError(429, 'Too many attempts. Try again in a few minutes.');
      throw new ApiError(409, 'This ride is no longer ready to start.');
    }
    case 'complete':
      filter.captain = accountId;
      filter.status = 'ongoing';
      update.status = 'completed';
      break;
    case 'cancel':
      filter.user = accountId;
      filter.status = { $in: ['pending', 'accepted'] };
      update.status = 'cancelled';
      break;
    default:
      throw new ApiError(400, 'Unknown ride action.');
  }

  try {
    const ride = await rides.findOneAndUpdate(filter, { $set: update }, { returnDocument: 'after' });
    if (!ride) throw new ApiError(409, 'This ride is no longer available for that action.');
    return rideView(ride, role);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) throw new ApiError(409, 'Finish your active ride before accepting another one.');
    throw error;
  }
}
