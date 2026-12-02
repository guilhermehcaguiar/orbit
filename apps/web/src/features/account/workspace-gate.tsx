'use client';

import type { ReactNode } from 'react';
import { useAuth } from '@clerk/nextjs';
import { setWorkspaceOwner } from '@/features/workspace/store';

/** Libera o workspace só depois de conhecer a conta, para ler e gravar no espaço dela. */
export function AccountWorkspaceGate({ children }: { children: ReactNode }) {
  const { isLoaded, userId } = useAuth();
  if (!isLoaded || !userId) return <p className="work-notice" role="status">Carregando sua conta…</p>;
  setWorkspaceOwner(userId);
  return children;
}
