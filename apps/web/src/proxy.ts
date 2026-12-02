import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server';
import { accountEnabled, webConfig } from './features/account/config';

const workspacePaths = ['/app', '/calendar', '/subjects', '/tasks', '/exams', '/pomodoro', '/ai', '/statistics', '/settings'];
const requiresAccount = (path: string) => path.startsWith('/account') || workspacePaths.includes(path);

const authenticate = clerkMiddleware(async (auth, request) => {
  if (requiresAccount(request.nextUrl.pathname)) await auth.protect();
}, () => ({
  signInUrl: '/login',
  signUpUrl: '/cadastro',
  authorizedParties: [webConfig().frontendUrl],
}));

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  if (accountEnabled()) return authenticate(request, event);
  if (request.nextUrl.pathname.startsWith('/account')) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/account/:path*', '/api/account/:path*', '/login', '/cadastro',
    '/app', '/calendar', '/subjects', '/tasks', '/exams', '/pomodoro', '/ai', '/statistics', '/settings'],
};
