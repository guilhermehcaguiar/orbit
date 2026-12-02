import { accountBodyLimits, accountMessages } from '@orbit/contracts';

/** Recursos da conta servidos pela API. Cada novo recurso entra aqui, com seu limite de corpo, e ganha uma rota de uma linha. */
export type AccountResource = keyof typeof accountBodyLimits;

/** Porta da sessão: quem está na requisição e o token que a API aceita. */
export interface AccountSession {
  userId: string | null;
  getToken: () => Promise<string | null>;
}

export interface GatewayDependencies {
  enabled: boolean;
  apiBase: string;
  session: () => Promise<AccountSession>;
  /** Porta do upstream: o `fetch` global em produção, um stub nos testes. */
  fetch: (url: URL, init: RequestInit) => Promise<Response>;
  timeoutMs?: number;
}

const headers = { 'Cache-Control': 'no-store' };
const reply = (status: number, message: string) => Response.json({ message }, { status, headers });

async function upstreamMessage(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  const message = typeof body === 'object' && body !== null && 'message' in body ? body.message : null;
  if (typeof message === 'string' && message) return message;
  if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  return null;
}

/**
 * Encaminha uma requisição da web para a API em nome da conta: confere a origem, troca a sessão por um token,
 * limita o corpo, aplica timeout e traduz as respostas para `{ message }` exibível.
 */
export function createAccountGateway(dependencies: GatewayDependencies) {
  const { enabled, apiBase, session, fetch, timeoutMs = 15_000 } = dependencies;
  return async function forward(request: Request, resource: AccountResource, id?: string): Promise<Response> {
    if (!enabled) return reply(503, accountMessages.unavailable);
    if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== new URL(request.url).origin) {
      return reply(403, accountMessages.invalidOrigin);
    }
    const current = await session();
    if (!current.userId) return reply(401, accountMessages.signIn);
    const token = await current.getToken();
    if (!token) return reply(401, accountMessages.sessionExpired);
    let body: string | undefined;
    if (request.method === 'POST' || request.method === 'PUT') {
      body = await request.text();
      if (new TextEncoder().encode(body).length > accountBodyLimits[resource]) return reply(413, accountMessages.tooLarge);
    }
    const url = new URL(`${apiBase}/${resource}${id ? `/${encodeURIComponent(id)}` : ''}`);
    let response: Response;
    try {
      response = await fetch(url, { method: request.method, cache: 'no-store', redirect: 'error', body,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      return reply(502, accountMessages.connection);
    }
    if (response.status === 204) return new Response(null, { status: 204, headers });
    // 409 carrega o documento atual da conta para a sincronização unir as edições.
    if (response.ok || response.status === 409) return Response.json(await response.json(), { status: response.status, headers });
    if (response.status === 401) return reply(401, accountMessages.sessionExpired);
    if (response.status < 500) return reply(response.status, await upstreamMessage(response) ?? accountMessages.failed);
    return reply(response.status, accountMessages.failed);
  };
}
