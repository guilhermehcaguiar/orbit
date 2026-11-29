import type { ReactNode } from 'react';
import { AppNavigation } from '@/components/app-navigation';
import { WorkspaceStorageNotice } from '@/features/workspace/focus';
import { AppHeader } from '@/components/app-header';
import { accountEnabled } from '@/features/account/config';

export function AppShell({ children }: { children: ReactNode }) {
  return <><a className="skip-link" href="#main-content">Pular para o conteúdo</a><AppNavigation /><div className="app-shell"><AppHeader accountAvailable={accountEnabled()} /><main id="main-content" className="app-content" tabIndex={-1}><WorkspaceStorageNotice />{children}</main><footer className="app-footer"><span>Orbit</span><span>Registros salvos neste navegador</span></footer></div></>;
}
