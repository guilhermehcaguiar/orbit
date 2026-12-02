/** Configuração do servidor web, validada de uma vez. Sem `server-only` para ser testável em Node. */
export interface WebConfig {
  /** Com as duas chaves do Clerk, o workspace exige conta. */
  accountEnabled: boolean;
  /** URL base da API, sem barra final. */
  apiBase: string;
  /** Origem exata da web, igual ao `FRONTEND_URL` da API. */
  frontendUrl: string;
  /** SHA completo do commit publicado, quando conhecido. */
  revision: string | null;
}

export interface WebEnvironment {
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?: string;
  CLERK_SECRET_KEY?: string;
  API_URL?: string;
  FRONTEND_URL?: string;
  VERCEL_ENV?: string;
  VERCEL_GIT_COMMIT_SHA?: string;
  ORBIT_DEPLOY_REVISION?: string;
}

const local = (url: URL) => url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);

export function readWebConfig(env: WebEnvironment): WebConfig {
  const publishableKey = Boolean(env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  if (publishableKey !== Boolean(env.CLERK_SECRET_KEY)) {
    throw new Error('Configure both Clerk keys or leave both unset for the local workspace.');
  }
  if (!publishableKey && env.VERCEL_ENV === 'production') {
    throw new Error('Production requires the Clerk keys: the workspace is only available with an account.');
  }
  const api = new URL(env.API_URL || 'http://localhost:3001/api/v1');
  if (api.protocol !== 'https:' && !local(api)) throw new Error('API_URL requires HTTPS, except on localhost.');
  const frontend = new URL(env.FRONTEND_URL || 'http://localhost:3000');
  if (frontend.origin !== (env.FRONTEND_URL || 'http://localhost:3000') || (frontend.protocol !== 'https:' && !local(frontend))) {
    throw new Error('FRONTEND_URL must be an exact HTTPS origin, except on localhost.');
  }
  const revision = env.VERCEL_GIT_COMMIT_SHA || env.ORBIT_DEPLOY_REVISION || '';
  return {
    accountEnabled: publishableKey,
    apiBase: api.href.replace(/\/$/, ''),
    frontendUrl: frontend.origin,
    revision: /^[a-f0-9]{40}$/.test(revision) ? revision : null,
  };
}
