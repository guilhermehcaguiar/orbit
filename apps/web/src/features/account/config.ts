import 'server-only';
import { readWebConfig, type WebConfig } from './web-config.ts';

let config: WebConfig | undefined;

/** Lê e valida o ambiente do servidor uma vez por processo. */
export function webConfig() {
  config ??= readWebConfig({
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
    API_URL: process.env.API_URL,
    FRONTEND_URL: process.env.FRONTEND_URL,
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA,
    ORBIT_DEPLOY_REVISION: process.env.ORBIT_DEPLOY_REVISION,
  });
  return config;
}

export const accountEnabled = () => webConfig().accountEnabled;
