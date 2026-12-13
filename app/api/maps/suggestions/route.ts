import { address, api, requireUser } from '@/lib/server/api';
import { suggestions } from '@/lib/server/maps';

export const GET = api(async (request) => {
  await requireUser(request, 'rider');
  return suggestions(address(request.nextUrl.searchParams.get('input')));
});
