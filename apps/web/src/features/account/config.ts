import 'server-only';

export function accountEnabled() {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (Boolean(publishableKey) !== Boolean(secretKey)) {
    throw new Error('Configure both Clerk keys or leave both unset for the local workspace.');
  }
  return Boolean(publishableKey && secretKey);
}
