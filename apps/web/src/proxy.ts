import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server';
import { accountEnabled } from './features/account/config';

const authenticate = clerkMiddleware(async (auth, request) => {
  if (request.nextUrl.pathname.startsWith('/account')) await auth.protect();
}, () => ({
  signInUrl: '/login',
  signUpUrl: '/cadastro',
  authorizedParties: [process.env.FRONTEND_URL ?? 'http://localhost:3000'],
}));

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  if (accountEnabled()) return authenticate(request, event);
  if (request.nextUrl.pathname.startsWith('/account')) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/account/:path*', '/api/account/:path*', '/login', '/cadastro'],
};
