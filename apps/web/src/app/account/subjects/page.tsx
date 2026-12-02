import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { UserButton } from '@clerk/nextjs';
import { ThemeProvider } from '@orbit/design-system';
import { Brand } from '@/components/brand';
import { accountEnabled } from '@/features/account/config';
import { AccountSubjects } from '@/features/account/subjects';

export const dynamic = 'force-dynamic';

export default async function AccountSubjectsPage() {
  if (!accountEnabled()) redirect('/login');
  const session = await auth();
  if (!session.userId) redirect('/login');
  return <ThemeProvider><div className="account-page public-container">
    <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
    <header className="auth-header"><Brand /><div className="account-actions"><Link className="text-link" href="/app">Voltar ao meu espaço</Link><UserButton /></div></header>
    <main id="main-content" tabIndex={-1}><AccountSubjects /></main>
  </div></ThemeProvider>;
}
