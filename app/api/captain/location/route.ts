import { api, ApiError, objectId, readBody, requireUser } from '@/lib/server/api';
import { captainLocations } from '@/lib/server/rides';

export const PUT = api(async (request) => {
  const user = await requireUser(request, 'captain');
  const { lat, lng } = await readBody(request);
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
    throw new ApiError(400, 'Invalid coordinates.');
  }
  await captainLocations().updateOne({ _id: objectId(user.id) }, {
    $set: { location: { lat, lng }, updatedAt: new Date() },
  }, { upsert: true });
  return { ok: true };
});
