import { forwardToAccount } from '@/features/account/forward-request';

type Context = { params: Promise<{ id: string }> };
export async function PUT(request: Request, context: Context) { return forwardToAccount(request, 'subjects', (await context.params).id); }
export async function DELETE(request: Request, context: Context) { return forwardToAccount(request, 'subjects', (await context.params).id); }
