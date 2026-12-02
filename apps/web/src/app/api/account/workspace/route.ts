import { forwardToAccount } from '@/features/account/forward-request';

export function GET(request: Request) { return forwardToAccount(request, 'workspace'); }
export function PUT(request: Request) { return forwardToAccount(request, 'workspace'); }
