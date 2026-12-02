import 'server-only';
import { auth } from '@clerk/nextjs/server';
import { webConfig } from './config';
import { createAccountGateway, type AccountResource } from './gateway.ts';

let forward: ReturnType<typeof createAccountGateway> | undefined;

/** Gateway da conta com os adapters reais: sessão do Clerk e `fetch` global. */
export function forwardToAccount(request: Request, resource: AccountResource, id?: string) {
  const { accountEnabled, apiBase } = webConfig();
  forward ??= createAccountGateway({ enabled: accountEnabled, apiBase, session: auth, fetch: (url, init) => fetch(url, init) });
  return forward(request, resource, id);
}
