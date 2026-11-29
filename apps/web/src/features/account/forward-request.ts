import 'server-only';
import { auth } from '@clerk/nextjs/server';
import type { NextRequest } from 'next/server';
import { accountEnabled } from './config';

export async function forwardSubjects(request: NextRequest, id?: string) {
  const headers = { 'Cache-Control': 'no-store' };
  if (!accountEnabled()) return Response.json({ message: 'Acesso à conta indisponível.' }, { status: 503, headers });
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== request.nextUrl.origin) {
    return Response.json({ message: 'Origem inválida.' }, { status: 403, headers });
  }
  const session = await auth();
  if (!session.userId) return Response.json({ message: 'Entre na sua conta.' }, { status: 401, headers });
  const token = await session.getToken();
  if (!token) return Response.json({ message: 'Sessão expirada.' }, { status: 401, headers });
  const base = process.env.API_URL ?? 'http://localhost:3001/api/v1';
  const url = new URL(`${base.replace(/\/$/, '')}/subjects${id ? `/${encodeURIComponent(id)}` : ''}`);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
    throw new Error('API_URL requires HTTPS, except on localhost.');
  }
  let body: string | undefined;
  if (request.method === 'POST' || request.method === 'PUT') {
    body = await request.text();
    if (body.length > 4096) return Response.json({ message: 'Registro muito grande.' }, { status: 413, headers });
  }
  try {
    const response = await fetch(url, { method: request.method, cache: 'no-store', redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body,
      signal: AbortSignal.timeout(15_000) });
    if (response.status === 204) return new Response(null, { status: 204, headers });
    if (!response.ok) {
      const message = response.status === 401 ? 'Sua sessão expirou. Entre novamente.'
        : response.status === 404 ? 'Disciplina não encontrada.'
        : response.status === 400 ? 'Confira os dados da disciplina.' : 'Não foi possível acessar suas disciplinas.';
      return Response.json({ message }, { status: response.status, headers });
    }
    return Response.json(await response.json(), { status: response.status, headers });
  } catch {
    return Response.json({ message: 'A conexão com sua conta está indisponível. Tente novamente.' }, { status: 502, headers });
  }
}
