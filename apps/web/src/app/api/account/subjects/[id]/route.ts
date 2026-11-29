import type { NextRequest } from 'next/server';
import { forwardSubjects } from '@/features/account/forward-request';

type Context = { params: Promise<{ id: string }> };
export async function PUT(request: NextRequest, context: Context) {
  return forwardSubjects(request, (await context.params).id);
}
export async function DELETE(request: NextRequest, context: Context) {
  return forwardSubjects(request, (await context.params).id);
}
