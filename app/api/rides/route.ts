import { address, api, ApiError, readBody, requireUser } from '@/lib/server/api';
import { quote } from '@/lib/server/maps';
import { bookRide, dashboard } from '@/lib/server/rides';
import { isRole, isVehicleType } from '@/lib/shared/roles';

export const GET = api(async (request) => {
  const role = request.nextUrl.searchParams.get('role') ?? 'rider';
  if (!isRole(role)) throw new ApiError(400, 'Unknown account type.');
  return dashboard(await requireUser(request, role), role);
});

export const POST = api(async (request) => {
  const user = await requireUser(request, 'rider');
  const body = await readBody(request);
  const pickup = address(body.pickup);
  const destination = address(body.destination);
  if (pickup.toLowerCase() === destination.toLowerCase()) throw new ApiError(400, 'Choose two different addresses.');
  const { vehicleType } = body;
  if (!isVehicleType(vehicleType)) throw new ApiError(400, 'Choose a vehicle.');
  const { fares, ...route } = await quote(pickup, destination);
  return bookRide({ pickup, destination, vehicleType, fare: fares[vehicleType], ...route }, user);
});
