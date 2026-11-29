import type { NextRequest } from 'next/server';
import { forwardSubjects } from '@/features/account/forward-request';

export function GET(request: NextRequest) { return forwardSubjects(request); }
export function POST(request: NextRequest) { return forwardSubjects(request); }
