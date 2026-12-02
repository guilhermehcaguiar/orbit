import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test, mock } from 'node:test';
import { readFile } from 'node:fs/promises';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { PGlite } from '@electric-sql/pglite';
import { HealthModule } from '../dist/modules/health/health.module.js';
import { WorkspaceModule } from '../dist/modules/workspace/workspace.module.js';
import { DatabaseService } from '../dist/database/database.service.js';
import { configureApp } from '../dist/config/configure-app.js';

const issuer = 'https://identity.orbit.test';
const origin = 'http://localhost:3000';
let db;
let app;
let privateKey;
let fetchMock;

async function token(subject = 'alice', overrides = {}, key = privateKey, tokenIssuer = issuer) {
  return new SignJWT({ sid: `session_${subject}`, azp: origin, ...overrides })
    .setProtectedHeader({ alg: 'RS256', kid: 'orbit-test' })
    .setIssuer(tokenIssuer).setSubject(subject).setIssuedAt().setExpirationTime('2m').sign(key);
}
async function request(method, path = '', payload, authorization) {
  return app.inject({ method, url: `/api/v1/workspace${path}`, payload,
    headers: authorization === undefined ? {} : { authorization } });
}

before(async () => {
  const keys = await generateKeyPair('RS256');
  privateKey = keys.privateKey;
  const publicJwk = { ...await exportJWK(keys.publicKey), kid: 'orbit-test', alg: 'RS256', use: 'sig' };
  fetchMock = mock.method(globalThis, 'fetch', async url => {
    assert.equal(String(url), `${issuer}/.well-known/jwks.json`);
    return new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  db = new PGlite();
  for (const file of ['0000_milky_namorita', '0001_eminent_lilith', '0002_ambitious_valkyrie', '0003_workspaces']) {
    await db.exec(await readFile(new URL(`../drizzle/${file}.sql`, import.meta.url), 'utf8'));
  }
  await db.exec(`CREATE ROLE orbit_test_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;
    GRANT USAGE ON SCHEMA public TO orbit_test_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON subjects, user_identities, workspaces TO orbit_test_runtime;
    SET ROLE orbit_test_runtime;`);
  const pool = { query: ({ text }) => db.query(text), connect: async () => ({ query: (sql, params) => db.query(sql, params), release() {} }) };
  class TestDatabaseModule {}
  // The same restricted PostgreSQL connection is reused across requests to expose identity leaks.
  const { Global } = await import('@nestjs/common');
  Global()(TestDatabaseModule);
  Module({ providers: [{ provide: DatabaseService, useValue: { getClient: () => pool, getDatabase: () => null } }], exports: [DatabaseService] })(TestDatabaseModule);
  class TestApp {}
  Module({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true,
    load: [() => ({ NODE_ENV: 'test', API_PORT: 3001, FRONTEND_URL: origin, AUTH_ISSUER: issuer })] }), TestDatabaseModule, WorkspaceModule, HealthModule] })(TestApp);
  app = await NestFactory.create(TestApp, new FastifyAdapter(), { logger: false });
  await configureApp(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});
after(async () => { await app?.close(); await db?.close(); fetchMock?.mock.restore(); });

test('protected HTTP routes reject missing, malformed, expired and forged sessions', async () => {
  for (const authorization of [undefined, 'invalid', 'Bearer invalid']) {
    assert.equal((await request('GET', '', undefined, authorization)).statusCode, 401);
  }
  const wrongKeys = await generateKeyPair('RS256');
  assert.equal((await request('GET', '', undefined, `Bearer ${await token('alice', {}, wrongKeys.privateKey)}`)).statusCode, 401);
  const expired = await new SignJWT({ sid: 'session', azp: origin }).setProtectedHeader({ alg: 'RS256', kid: 'orbit-test' })
    .setIssuer(issuer).setSubject('alice').setIssuedAt().setExpirationTime(946684800).sign(privateKey);
  assert.equal((await request('GET', '', undefined, `Bearer ${expired}`)).statusCode, 401);
  assert.equal((await request('GET', '', undefined, `Bearer ${await token('alice', {}, privateKey, 'https://wrong-issuer.example')}`)).statusCode, 401);
  for (const claims of [{ azp: 'https://untrusted.example' }, { sid: '' }, { sts: 'pending' }]) {
    assert.equal((await request('GET', '', undefined, `Bearer ${await token('alice', claims)}`)).statusCode, 401);
  }
  assert.equal((await request('PUT', '', { document: {}, revision: 0 })).statusCode, 401);
});

test('each account reads and writes only its own workspace on a reused database connection', async () => {
  const alice = `Bearer ${await token('alice')}`;
  const bob = `Bearer ${await token('bob')}`;
  assert.deepEqual((await request('GET', '', undefined, alice)).json(), { document: null, revision: 0 });
  const created = await request('PUT', '', { document: { name: 'Alice', subjects: [{ id: 's1', name: 'Cálculo', teacher: '' }] }, revision: 0 }, alice);
  assert.equal(created.statusCode, 200, created.body);
  assert.deepEqual(created.json(), { saved: true, revision: 1 });
  assert.deepEqual((await request('GET', '', undefined, bob)).json(), { document: null, revision: 0 });
  assert.deepEqual((await request('PUT', '', { document: { name: 'Bob' }, revision: 0 }, bob)).json(), { saved: true, revision: 1 });
  const read = (await request('GET', '', undefined, alice)).json();
  assert.equal(read.revision, 1);
  assert.equal(read.document.name, 'Alice');
});

test('a save based on an old revision returns 409 with the current document instead of overwriting it', async () => {
  const carol = `Bearer ${await token('carol')}`;
  await request('PUT', '', { document: { name: 'notebook' }, revision: 0 }, carol);
  assert.deepEqual((await request('PUT', '', { document: { name: 'phone' }, revision: 1 }, carol)).json(), { saved: true, revision: 2 });
  const stale = await request('PUT', '', { document: { name: 'old tab' }, revision: 1 }, carol);
  assert.equal(stale.statusCode, 409);
  assert.deepEqual(stale.json(), { saved: false, document: { name: 'phone' }, revision: 2 });
  const repeatedCreate = await request('PUT', '', { document: { name: 'second device' }, revision: 0 }, carol);
  assert.equal(repeatedCreate.statusCode, 409);
  assert.equal(repeatedCreate.json().revision, 2);
});

test('an account without a workspace starts from the subjects it saved before synchronisation', async () => {
  await db.exec('RESET ROLE');
  try {
    const identity = await db.query("INSERT INTO user_identities (issuer, external_id) VALUES ($1, 'dave') RETURNING id", [issuer]);
    await db.query("INSERT INTO subjects (user_id, name, teacher) VALUES ($1, 'Física', 'Ana')", [identity.rows[0].id]);
  } finally { await db.exec('SET ROLE orbit_test_runtime'); }
  const snapshot = (await request('GET', '', undefined, `Bearer ${await token('dave')}`)).json();
  assert.equal(snapshot.revision, 0);
  assert.deepEqual(snapshot.document.subjects.map(({ name, teacher }) => ({ name, teacher })), [{ name: 'Física', teacher: 'Ana' }]);
});

test('HTTP validation rejects malformed saves and client-supplied ownership with a readable message', async () => {
  const auth = `Bearer ${await token('erin')}`;
  for (const payload of [{ document: [], revision: 0 }, { document: {}, revision: -1 }, { document: {}, revision: 0, userId: 'other' }, { revision: 0 }]) {
    const response = await request('PUT', '', payload, auth);
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().message, 'Os dados do espaço de estudos são inválidos.');
  }
});

test('RLS independently hides every workspace without transaction identity and prevents forging ownership', async () => {
  await request('PUT', '', { document: { name: 'Frank' }, revision: 0 }, `Bearer ${await token('frank')}`);
  assert.deepEqual((await db.query('SELECT user_id FROM workspaces')).rows, []);
  await db.exec('BEGIN');
  try {
    await db.query("SELECT set_config('orbit.user_id', $1, true)", ['00000000-0000-4000-8000-000000000001']);
    assert.deepEqual((await db.query('SELECT user_id FROM workspaces')).rows, []);
    await assert.rejects(db.query("INSERT INTO workspaces (user_id, document) VALUES ('00000000-0000-4000-8000-000000000002', '{}')"), /row-level security/);
  } finally { await db.exec('ROLLBACK'); }
});

test('authenticated operations refuse a superuser connection instead of bypassing RLS', async () => {
  await db.exec('RESET ROLE');
  try {
    assert.equal((await request('GET', '', undefined, `Bearer ${await token()}`)).statusCode, 503);
  } finally { await db.exec('SET ROLE orbit_test_runtime'); }
});

test('forwarded headers cannot bypass rate limiting from the same network origin', async () => {
  let response;
  for (let index = 0; index < 101; index++) {
    response = await app.inject({ method: 'GET', url: '/api/v1/workspace', remoteAddress: '198.51.100.9',
      headers: { 'x-forwarded-for': `203.0.113.${index + 1}` } });
  }
  assert.equal(response.statusCode, 429);
});

test('deployment readiness accepts the migrated database and rejects a role that bypasses RLS', async t => {
  const revision = 'a'.repeat(40);
  const previous = process.env.ORBIT_DEPLOY_REVISION;
  process.env.ORBIT_DEPLOY_REVISION = revision;
  t.after(async () => {
    if (previous === undefined) delete process.env.ORBIT_DEPLOY_REVISION;
    else process.env.ORBIT_DEPLOY_REVISION = previous;
    await db.exec('SET ROLE orbit_test_runtime');
  });
  const check = () => app.inject({ method: 'GET', url: '/api/v1/health/deployment' });
  const ready = await check();
  assert.equal(ready.statusCode, 200);
  assert.deepEqual(ready.json(), { revision: process.env.RENDER_GIT_COMMIT ?? revision, database: 'up' });
  await db.exec('RESET ROLE');
  assert.equal((await check()).statusCode, 503);
});
