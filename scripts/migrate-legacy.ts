import { MongoClient, ObjectId } from 'mongodb';
import { prepareRides, ridesCollection } from '../lib/server/db';
import { authCollections, isVehicleType, type Role } from '../lib/shared/roles';
import type { RideDocument } from '../lib/server/models';

interface LegacyAccount {
  _id: ObjectId;
  fullname?: { firstname?: string; lastname?: string };
  email?: string;
  password?: string;
  vehicle?: { vehicleType?: string; color?: string; plate?: string; capacity?: number };
  legacyImport?: boolean;
}

interface LegacyRide {
  _id: ObjectId;
  user?: ObjectId;
  captain?: ObjectId;
  pickup?: string;
  destination?: string;
  fare?: number;
  status?: string;
  duration?: number;
  distance?: number;
  paymentID?: string;
  orderId?: string;
  signature?: string;
}

const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--apply' && arg !== '--dry-run') || args.length > 1) {
  throw new Error('Use --dry-run or --apply.');
}
const apply = args.includes('--apply');
const targetUri = process.env.MONGODB_URI;
const sourceUri = process.env.LEGACY_MONGODB_URI;
if (!sourceUri || !targetUri) throw new Error('Set LEGACY_MONGODB_URI and MONGODB_URI in .env.local.');

const sourceClient = new MongoClient(sourceUri, { serverSelectionTimeoutMS: 5000 });
const targetClient = new MongoClient(targetUri, { serverSelectionTimeoutMS: 5000 });
const source = sourceClient.db();
const target = targetClient.db();

async function importAccounts(role: Role, sourceName: string) {
  const names = authCollections(role);
  const users = target.collection<LegacyAccount>(names.user);
  const accounts = target.collection(names.account);
  const seen = new Set();
  if (apply) await users.createIndex({ email: 1 }, { unique: true, name: `${names.user}_email_uidx` });

  for await (const record of source.collection<LegacyAccount>(sourceName).find()) {
    const { _id, fullname, password, vehicle } = record;
    const email = record.email?.trim().toLowerCase();
    const name = [fullname?.firstname, fullname?.lastname].filter(Boolean).join(' ');
    if (!(_id instanceof ObjectId) || !email || !name || !password || !/^\$2[aby]\$\d{2}\$.{53}$/.test(password)) {
      throw new Error(`Invalid legacy account in ${sourceName} with ID ${_id}.`);
    }
    if (seen.has(email)) throw new Error(`Duplicate normalized email in ${sourceName} at ID ${_id}.`);
    seen.add(email);
    const conflict = await users.findOne({ $or: [{ email }, { _id }] });
    if (conflict && (!conflict._id.equals(_id) || conflict.email !== email || !conflict.legacyImport)) {
      throw new Error(`Target account conflicts with legacy ${role} ID ${_id}.`);
    }

    const vehicleDetails = role === 'captain' ? {
      vehicleType: vehicle?.vehicleType === 'motorcycle' ? 'moto' : vehicle?.vehicleType,
      vehicleColor: vehicle?.color,
      vehiclePlate: vehicle?.plate,
      vehicleCapacity: vehicle?.capacity,
    } : {};
    if (role === 'captain' && !isVehicleType(vehicleDetails.vehicleType)) {
      throw new Error(`Unknown vehicle type on legacy captain ID ${_id}.`);
    }
    if (!apply) continue;
    const createdAt = _id.getTimestamp();
    await users.updateOne({ _id }, {
      $setOnInsert: { name, email, emailVerified: false, createdAt, updatedAt: createdAt, legacyImport: true, ...vehicleDetails },
    }, { upsert: true });
    await accounts.updateOne({ userId: _id, providerId: 'credential' }, {
      $setOnInsert: { accountId: String(_id), password, createdAt, updatedAt: createdAt },
    }, { upsert: true });
  }
  console.log(`${role} accounts: ${seen.size}`);
}

async function importRides() {
  const rides = apply ? await prepareRides(target) : target.collection<RideDocument>(ridesCollection);
  let total = 0;
  let closed = 0;
  for await (const old of source.collection<LegacyRide>('rides').find()) {
    const { _id, user, captain, pickup, destination, fare, duration, distance, paymentID, orderId, signature } = old;
    if (!(_id instanceof ObjectId) || !(user instanceof ObjectId) || !pickup || !destination || typeof fare !== 'number' || !Number.isFinite(fare)) {
      throw new Error(`Invalid legacy ride with ID ${_id}.`);
    }
    const status = old.status === 'completed' ? 'completed' : 'cancelled';
    if (status !== old.status) closed += 1;
    total += 1;
    if (!apply) continue;
    const date = _id.getTimestamp();
    await rides.updateOne({ _id }, {
      $setOnInsert: {
        user, ...(captain instanceof ObjectId ? { captain } : {}),
        pickup, destination, fare, status, createdAt: date, updatedAt: date,
        ...(Number.isFinite(duration) ? { duration } : {}),
        ...(Number.isFinite(distance) ? { distance } : {}),
        ...(paymentID ? { paymentID } : {}),
        ...(orderId ? { orderId } : {}),
        ...(signature ? { signature } : {}),
      },
    }, { upsert: true });
  }
  console.log(`Ride records: ${total} (${closed} unfinished rides copied as cancelled)`);
}

try {
  console.log(apply ? 'Applying legacy import' : 'Dry run. No records will be written.');
  await importAccounts('rider', 'users');
  await importAccounts('captain', 'captains');
  await importRides();
} finally {
  await Promise.all([sourceClient.close(), targetClient.close()]);
}
