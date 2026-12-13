import { ObjectId } from 'mongodb';
import type { NextRequest } from 'next/server';
import type { Role } from '../shared/roles';
import { getSessionUser } from './auth';

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function api<Context = unknown>(handler: (request: NextRequest, context: Context) => Promise<unknown>) {
  return async (request: NextRequest, context: Context) => {
    try {
      const result = await handler(request, context);
      return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      if (error instanceof ApiError) return Response.json({ message: error.message }, { status: error.status });
      console.error('Rideway request failed', error);
      return Response.json({ message: 'The request could not be completed. Try again shortly.' }, { status: 500 });
    }
  };
}

export async function requireUser(request: Request, role: Role) {
  const user = await getSessionUser(role, request.headers);
  if (!user) throw new ApiError(401, 'Please sign in again.');
  return user;
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get('origin') !== new URL(process.env.BETTER_AUTH_URL ?? '').origin) {
    throw new ApiError(403, 'Request origin is not allowed.');
  }
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'Send a JSON body.');
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'Invalid request body.');
  return body as Record<string, unknown>;
}

export function objectId(id: unknown) {
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) throw new ApiError(400, 'Invalid ride ID.');
  return new ObjectId(id);
}

export function address(value: unknown) {
  if (typeof value !== 'string' || value.trim().length < 3 || value.trim().length > 250) {
    throw new ApiError(400, 'Enter an address between 3 and 250 characters.');
  }
  return value.trim();
}
