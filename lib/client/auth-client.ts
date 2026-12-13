'use client';

import { inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { captainVehicleFields } from '../shared/auth-fields';
import { authPath } from '../shared/roles';

export const authClients = {
  rider: createAuthClient({ basePath: authPath('rider') }),
  captain: createAuthClient({
    basePath: authPath('captain'),
    plugins: [inferAdditionalFields({ user: captainVehicleFields })],
  }),
};
