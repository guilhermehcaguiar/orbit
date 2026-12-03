import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { inter, sora } from '@/styles/fonts';
import '@/app/globals.css';
import { ClerkProvider } from '@clerk/nextjs';
import { ptBR } from '@clerk/localizations';
import { accountEnabled } from '@/features/account/config';

export const metadata: Metadata = {
  title: 'Orbit',
  description: 'Seu foco em órbita.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" data-theme="dark" data-scroll-behavior="smooth" className={`${inter.variable} ${sora.variable}`}>
      <body>{accountEnabled() ? <ClerkProvider localization={ptBR} appearance={{ options: { unsafe_disableDevelopmentModeWarnings: true } }} signInUrl="/login" signUpUrl="/cadastro" signInFallbackRedirectUrl="/app" signUpFallbackRedirectUrl="/app">{children}</ClerkProvider> : children}</body>
    </html>
  );
}
