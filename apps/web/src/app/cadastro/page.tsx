import type { Metadata } from 'next';
import { AuthCard } from '@/components/public/auth-card';
import { accountEnabled } from '@/features/account/config';
import { AccountAccess } from '@/features/account/access';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Criar conta | Orbit', description: 'Crie sua conta no Orbit para acessar disciplinas em outros dispositivos.' };
export default function SignupPage() { return accountEnabled() ? <AccountAccess signup /> : <AuthCard mode="cadastro" />; }
