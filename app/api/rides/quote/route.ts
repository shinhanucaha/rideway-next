import { address, api, ApiError, requireUser } from '@/lib/server/api';
import { quote } from '@/lib/server/maps';

export const GET = api(async (request) => {
  await requireUser(request, 'rider');
  const query = request.nextUrl.searchParams;
  const pickup = address(query.get('pickup'));
  const destination = address(query.get('destination'));
  if (pickup.toLowerCase() === destination.toLowerCase()) throw new ApiError(400, 'Choose two different addresses.');
  return quote(pickup, destination);
});
