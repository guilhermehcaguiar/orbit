import 'server-only';

export function accountEnabled() {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (Boolean(publishableKey) !== Boolean(secretKey)) {
    throw new Error('Configure both Clerk keys or leave both unset for the local workspace.');
  }
  return Boolean(publishableKey && secretKey);
}

export function accountApiBase() {
  const base = new URL(process.env.API_URL ?? 'http://localhost:3001/api/v1');
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname))) {
    throw new Error('API_URL requires HTTPS, except on localhost.');
  }
  return base.href.replace(/\/$/, '');
}
