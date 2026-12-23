/** Cheap liveness probe for the LB / k8s: never calls the API. */
export const dynamic = 'force-static';

export function GET() {
  return Response.json({ status: 'ok', service: 'web' }, { headers: { 'Cache-Control': 'no-store' } });
}
