import { accountApiBase, accountEnabled } from '@/features/account/config';

const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  const revision = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.ORBIT_DEPLOY_REVISION;
  try {
    if (revision && /^[a-f0-9]{40}$/.test(revision) && accountEnabled()) {
      const response = await fetch(`${accountApiBase()}/health/deployment`, {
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
