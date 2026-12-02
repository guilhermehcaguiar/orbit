import type { ReactNode } from 'react';
import { AppNavigation } from '@/components/app-navigation';
import { WorkspaceStorageNotice } from '@/features/workspace/focus';
import { AppHeader } from '@/components/app-header';
import { accountEnabled } from '@/features/account/config';
import { AccountWorkspaceGate } from '@/features/account/workspace-gate';
import { auth } from '@clerk/nextjs/server';
import { SyncStatusText } from '@/features/workspace/sync-status';
import { redirect } from 'next/navigation';

export async function AppShell({ children }: { children: ReactNode }) {
  const account = accountEnabled();
  const userId = account ? (await auth()).userId : null;
  if (account && !userId) redirect('/login');
  const shell = <><a className="skip-link" href="#main-content">Pular para o conteúdo</a><AppNavigation /><div className="app-shell"><AppHeader accountAvailable={account} /><main id="main-content" className="app-content" tabIndex={-1}><WorkspaceStorageNotice />{children}</main><footer className="app-footer"><span>Orbit</span>{account ? <SyncStatusText /> : <span>Registros salvos neste navegador</span>}</footer></div></>;
  return userId ? <AccountWorkspaceGate userId={userId}>{shell}</AccountWorkspaceGate> : shell;
}
