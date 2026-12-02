import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountGateway } from '../src/features/account/gateway.ts';
import { readWebConfig } from '../src/features/account/web-config.ts';

const origin = 'https://orbit.test';
function setup({ enabled = true, userId = 'user_1', token = 'jwt', upstream } = {}) {
  const calls = [];
  const forward = createAccountGateway({
    enabled, apiBase: 'https://api.orbit.test/api/v1',
    session: async () => ({ userId, getToken: async () => token }),
    fetch: async (url, init) => { calls.push({ url: String(url), init }); return upstream ? upstream(url, init) : Response.json([]); },
  });
  return { forward, calls };
}
const request = (method = 'GET', body, headers = { origin }) => new Request(`${origin}/api/account/workspace`, { method, body, headers });
const read = async response => [response.status, response.status === 204 ? null : await response.json(), response.headers.get('cache-control')];

test('gateway forwards the session as a bearer token to the resource and keeps responses uncached', async () => {
  const { forward, calls } = setup({ upstream: () => Response.json({ saved: true, revision: 2 }) });
  assert.deepEqual(await read(await forward(request('PUT', '{"document":{},"revision":1}'), 'workspace')), [200, { saved: true, revision: 2 }, 'no-store']);
  assert.equal(calls[0].url, 'https://api.orbit.test/api/v1/workspace');
  assert.equal(calls[0].init.body, '{"document":{},"revision":1}');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer jwt');
  assert.equal(calls[0].init.redirect, 'error');
  await forward(request('DELETE'), 'workspace', 'a/b');
  assert.equal(calls[1].url, 'https://api.orbit.test/api/v1/workspace/a%2Fb');
});

test('gateway refuses before calling the API: disabled, cross-origin, signed out, expired session, oversized body', async () => {
  const cases = [
    [setup({ enabled: false }), request(), 503],
    [setup(), request('POST', '{}', { origin: 'https://evil.test' }), 403],
    [setup({ userId: null }), request(), 401],
    [setup({ token: null }), request(), 401],
    [setup(), request('PUT', JSON.stringify({ document: { notes: 'é'.repeat(270_000) }, revision: 0 })), 413],
  ];
  for (const [{ forward, calls }, input, status] of cases) {
    const response = await forward(input, 'workspace');
    assert.equal(response.status, status);
    assert.equal(typeof (await response.json()).message, 'string');
    assert.equal(calls.length, 0);
  }
});

test('gateway passes the API validation message through and hides server failures', async () => {
  const api = (status, body) => setup({ upstream: () => Response.json(body, { status }) }).forward(request('PUT', '{}'), 'workspace');
  assert.deepEqual(await read(await api(400, { statusCode: 400, message: 'Os dados do espaço de estudos são inválidos.' })), [400, { message: 'Os dados do espaço de estudos são inválidos.' }, 'no-store']);
  assert.deepEqual((await read(await api(404, { message: ['Não encontrado.'] })))[1], { message: 'Não encontrado.' });
  assert.deepEqual(await read(await api(409, { saved: false, document: { name: 'phone' }, revision: 3 })), [409, { saved: false, document: { name: 'phone' }, revision: 3 }, 'no-store']);
  assert.deepEqual((await read(await api(401, { message: 'jwt expired' })))[1], { message: 'Sua sessão expirou. Entre novamente.' });
  assert.deepEqual((await read(await api(500, { message: 'stack trace' })))[1], { message: 'Não foi possível acessar sua conta.' });
  const down = setup({ upstream: () => { throw new TypeError('fetch failed'); } });
  assert.equal((await down.forward(request(), 'workspace')).status, 502);
  const empty = setup({ upstream: () => new Response(null, { status: 204 }) });
  assert.deepEqual(await read(await empty.forward(request('DELETE'), 'workspace')), [204, null, 'no-store']);
});

test('web config validates Clerk keys, HTTPS origins and the deploy revision', () => {
  assert.deepEqual(readWebConfig({}), { accountEnabled: false, apiBase: 'http://localhost:3001/api/v1', frontendUrl: 'http://localhost:3000', revision: null });
  const production = readWebConfig({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk', CLERK_SECRET_KEY: 'sk', VERCEL_ENV: 'production',
    API_URL: 'https://api.orbit.test/api/v1/', FRONTEND_URL: 'https://orbit.test', VERCEL_GIT_COMMIT_SHA: 'a'.repeat(40) });
  assert.deepEqual(production, { accountEnabled: true, apiBase: 'https://api.orbit.test/api/v1', frontendUrl: 'https://orbit.test', revision: 'a'.repeat(40) });
  assert.throws(() => readWebConfig({ CLERK_SECRET_KEY: 'sk' }), /both Clerk keys/);
  assert.throws(() => readWebConfig({ VERCEL_ENV: 'production' }), /requires the Clerk keys/);
  assert.throws(() => readWebConfig({ API_URL: 'http://api.orbit.test' }), /HTTPS/);
  assert.throws(() => readWebConfig({ FRONTEND_URL: 'https://orbit.test/' }), /exact HTTPS origin/);
  assert.equal(readWebConfig({ ORBIT_DEPLOY_REVISION: 'abc' }).revision, null);
});
