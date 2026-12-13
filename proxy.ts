import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { authCookiePrefix, roles } from '@/lib/shared/roles';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const role = pathname === roles.captain.home || pathname === roles.captain.riding ? 'captain' : 'rider';

  // The page verifies the session with Better Auth before it renders.
  if (!getSessionCookie(request, { cookiePrefix: authCookiePrefix(role) })) {
    return NextResponse.redirect(new URL(roles[role].login, request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/home', '/riding', '/captain-home', '/captain-riding'],
};
