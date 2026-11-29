import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { sessionCookie } from '@/features/workspace/session';
import { ThemeProvider } from '@orbit/design-system';
import { WorkspaceConnection } from '@/features/workspace/connection';
import { FocusClock } from '@/features/workspace/focus';
import { AppShell } from '@/layouts/app-shell';

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  if (!(await cookies()).has(sessionCookie)) redirect('/login');
  return <ThemeProvider><WorkspaceConnection><FocusClock /><AppShell>{children}</AppShell></WorkspaceConnection></ThemeProvider>;
}
