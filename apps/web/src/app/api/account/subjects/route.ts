import { forwardToAccount } from '@/features/account/forward-request';

export function GET(request: Request) { return forwardToAccount(request, 'subjects'); }
export function POST(request: Request) { return forwardToAccount(request, 'subjects'); }
