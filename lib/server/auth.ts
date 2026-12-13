import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import bcrypt from 'bcryptjs';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { database } from './db';
import { captainVehicleFields } from '../shared/auth-fields';
import { authCollections, authCookiePrefix, authPath, isVehicleType, roles, type Role } from '../shared/roles';

function createRoleAuth(role: Role) {
  const collections = authCollections(role);
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!secret || secret.length < 32 || !baseURL) {
    throw new Error('Set BETTER_AUTH_URL and a BETTER_AUTH_SECRET with at least 32 characters.');
  }

  return betterAuth({
    secret,
    baseURL,
    basePath: authPath(role),
    database: mongodbAdapter(database()),
    advanced: { cookiePrefix: authCookiePrefix(role) },
    user: {
      modelName: collections.user,
      additionalFields: role === 'captain' ? captainVehicleFields : {},
    },
    account: { modelName: collections.account },
    session: { modelName: collections.session },
    verification: { modelName: collections.verification },
    emailAndPassword: {
      enabled: true,
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => /^\$2[aby]\$/.test(hash)
          ? bcrypt.compare(password, hash)
          : verifyPassword({ hash, password }),
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-up/email') {
          const body = ctx.body;
          if (typeof body?.name !== 'string' || body.name.trim().length < 3 || body.name.length > 100) {
            throw APIError.fromStatus('BAD_REQUEST', { message: 'Enter a name between 3 and 100 characters.' });
          }
          if (role === 'captain' && (
            !isVehicleType(body.vehicleType)
            || typeof body.vehicleColor !== 'string' || !body.vehicleColor.trim() || body.vehicleColor.length > 50
            || typeof body.vehiclePlate !== 'string' || body.vehiclePlate.trim().length < 3 || body.vehiclePlate.length > 20
            || typeof body.vehicleCapacity !== 'number' || !Number.isInteger(body.vehicleCapacity)
            || body.vehicleCapacity < 1 || body.vehicleCapacity > 12
          )) {
            throw APIError.fromStatus('BAD_REQUEST', { message: 'Enter valid vehicle details.' });
          }
        }
        if (role === 'captain' && ctx.path === '/update-user'
          && Object.keys(captainVehicleFields).some((field) => field in (ctx.body ?? {}))) {
          throw APIError.fromStatus('BAD_REQUEST', { message: 'Vehicle details are set during registration.' });
        }
      }),
    },
  });
}

const instances = new Map<Role, ReturnType<typeof createRoleAuth>>();

export function getAuth(role: Role) {
  const existing = instances.get(role);
  if (existing) return existing;
  const auth = createRoleAuth(role);
  instances.set(role, auth);
  return auth;
}

export async function getSessionUser(role: Role, requestHeaders: Headers) {
  const session = await getAuth(role).api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const { user } = session;
  return {
    id: user.id,
    name: user.name,
    vehicleType: 'vehicleType' in user && isVehicleType(user.vehicleType) ? user.vehicleType : undefined,
    vehiclePlate: 'vehiclePlate' in user && typeof user.vehiclePlate === 'string' ? user.vehiclePlate : undefined,
  };
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

export async function requirePageUser(role: Role) {
  const requestHeaders = await headers();
  const user = await getSessionUser(role, requestHeaders);
  if (!user) redirect(roles[role].login);
  return user;
}
