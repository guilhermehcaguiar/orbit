import type { Metadata } from 'next';
import { AuthCard } from '@/components/public/auth-card';
import { accountEnabled } from '@/features/account/config';
import { AccountAccess } from '@/features/account/access';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Entrar | Orbit', description: 'Entre na sua conta do Orbit ou use o espaço local.' };
export default function LoginPage() { return accountEnabled() ? <AccountAccess /> : <AuthCard mode="login" />; }
