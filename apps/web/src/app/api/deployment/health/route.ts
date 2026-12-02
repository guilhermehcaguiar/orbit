import { webConfig } from '@/features/account/config';

const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    const { revision, accountEnabled, apiBase } = webConfig();
    if (revision && accountEnabled) {
      const response = await fetch(`${apiBase}/health/deployment`, {
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        const api = await response.json();
        if (api.revision === revision && api.database === 'up') {
          return Response.json({ revision, database: 'up' }, { headers });
        }
      }
    }
  } catch {
    // Expose only the readiness state on the public route.
  }
  return Response.json({ status: 'unavailable' }, { status: 503, headers });
}
