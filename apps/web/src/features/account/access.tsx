import Link from 'next/link';
import { SignIn, SignUp } from '@clerk/nextjs';
import { Brand } from '@/components/brand';

export function AccountAccess({ signup = false }: { signup?: boolean }) {
  return <div className="auth-page">
    <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
    <header className="public-container auth-header"><Brand /><Link className="text-link" href="/">Voltar ao início</Link></header>
    <main id="main-content" className="public-container account-access" tabIndex={-1}>
      <h1>{signup ? 'Criar conta no Orbit' : 'Entrar no Orbit'}</h1>
      <p>{signup ? 'Crie sua conta para organizar disciplinas, tarefas, provas e foco.' : 'Entre para abrir seu espaço de estudos.'}</p>
      {signup ? <SignUp routing="hash" signInUrl="/login" fallbackRedirectUrl="/app" />
        : <SignIn routing="hash" signUpUrl="/cadastro" fallbackRedirectUrl="/app" />}
    </main>
  </div>;
}
