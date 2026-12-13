import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/lib/server/auth';
import { isRole } from '@/lib/shared/roles';

async function handle(request: Request, { params }: { params: Promise<{ role: string; all: string[] }> }) {
  const { role } = await params;
  if (!isRole(role)) return new Response(null, { status: 404 });
  const handler = toNextJsHandler(getAuth(role));
  return request.method === 'GET' ? handler.GET(request) : handler.POST(request);
}

export { handle as GET, handle as POST };
