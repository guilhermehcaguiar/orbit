'use client';

import type { ReactNode } from 'react';
import { setWorkspaceOwner } from '@/features/workspace/store';

/** Abre o workspace da conta já identificada no servidor, sem esperar o Clerk carregar no navegador. */
export function AccountWorkspaceGate({ userId, children }: { userId: string; children: ReactNode }) {
  setWorkspaceOwner(userId);
  return children;
}
