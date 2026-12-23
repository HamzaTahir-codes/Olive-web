import { timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

function authorized(req: NextRequest): boolean {
  const secret = process.env.REVALIDATE_SECRET;
  const given = req.headers.get('x-revalidate-secret');
  if (!secret || !given) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * On-demand ISR revalidation. Used by `start.cjs` on boot to replace pages that were
 * prerendered at image-build time (when the API is unreachable) with live data.
 * Body: { paths?: string[] } — omitted = revalidate the whole app.
 */
export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Invalid revalidate secret' } }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { paths?: unknown };
  const paths = Array.isArray(body.paths) ? body.paths.filter((p): p is string => typeof p === 'string' && p.startsWith('/')) : [];
  if (paths.length === 0) revalidatePath('/', 'layout');
  else paths.forEach((p) => revalidatePath(p));
  return NextResponse.json({ revalidated: paths.length ? paths : ['/ (layout)'], now: Date.now() });
}
