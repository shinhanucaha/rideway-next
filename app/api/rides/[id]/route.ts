import { api, ApiError, objectId, readBody, requireUser } from '@/lib/server/api';
import { changeRide } from '@/lib/server/rides';

import type { RideAction } from '@/lib/shared/rides';
import type { Role } from '@/lib/shared/roles';

const actionRoles = { accept: 'captain', start: 'captain', complete: 'captain', cancel: 'rider' } satisfies Record<RideAction, Role>;

function isRideAction(action: unknown): action is RideAction {
  return typeof action === 'string' && Object.hasOwn(actionRoles, action);
}

export const PATCH = api<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const { action, otp } = await readBody(request);
  if (!isRideAction(action)) throw new ApiError(400, 'Unknown ride action.');
  const role = actionRoles[action];
  const user = await requireUser(request, role);
  return changeRide(objectId((await params).id), user, role, action, otp);
});
