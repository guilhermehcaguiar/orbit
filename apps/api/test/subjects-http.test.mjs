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
import { SubjectsModule } from '../dist/modules/subjects/subjects.module.js';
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
  return app.inject({ method, url: `/api/v1/subjects${path}`, payload,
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
  for (const file of ['0000_milky_namorita', '0001_eminent_lilith', '0002_ambitious_valkyrie']) {
    await db.exec(await readFile(new URL(`../drizzle/${file}.sql`, import.meta.url), 'utf8'));
  }
  await db.exec(`CREATE ROLE orbit_test_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;
    GRANT USAGE ON SCHEMA public TO orbit_test_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON subjects, user_identities TO orbit_test_runtime;
    SET ROLE orbit_test_runtime;`);
  const pool = { query: ({ text }) => db.query(text), connect: async () => ({ query: (sql, params) => db.query(sql, params), release() {} }) };
  class TestDatabaseModule {}
  // The same restricted PostgreSQL connection is reused across requests to expose identity leaks.
  const { Global } = await import('@nestjs/common');
  Global()(TestDatabaseModule);
  Module({ providers: [{ provide: DatabaseService, useValue: { getClient: () => pool, getDatabase: () => null } }], exports: [DatabaseService] })(TestDatabaseModule);
  class TestApp {}
  Module({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true,
    load: [() => ({ NODE_ENV: 'test', API_PORT: 3001, FRONTEND_URL: origin, AUTH_ISSUER: issuer })] }), TestDatabaseModule, SubjectsModule, HealthModule] })(TestApp);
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
});

test('HTTP CRUD preserves ownership across two identities on a reused database connection', async () => {
  const alice = `Bearer ${await token('alice')}`;
  const bob = `Bearer ${await token('bob')}`;
  const created = await request('POST', '', { name: ' Cálculo ', teacher: ' Ana ' }, alice);
  assert.equal(created.statusCode, 201, created.body);
  const subject = created.json();
  assert.equal(subject.name, 'Cálculo');
  assert.equal(subject.teacher, 'Ana');
  assert.deepEqual((await request('GET', '', undefined, bob)).json(), []);
  assert.equal((await request('PUT', `/${subject.id}`, { name: 'Intrusão', teacher: '' }, bob)).statusCode, 404);
  assert.equal((await request('DELETE', `/${subject.id}`, undefined, bob)).statusCode, 404);
  assert.deepEqual((await request('GET', '', undefined, alice)).json(), [subject]);
  const updated = await request('PUT', `/${subject.id}`, { name: 'Cálculo II', teacher: '' }, alice);
  assert.equal(updated.statusCode, 200);
  assert.equal(updated.json().name, 'Cálculo II');
  assert.equal((await request('DELETE', `/${subject.id}`, undefined, alice)).statusCode, 204);
  assert.deepEqual((await request('GET', '', undefined, alice)).json(), []);
});

test('HTTP validation rejects empty names, invalid ids and client-supplied ownership', async () => {
  const auth = `Bearer ${await token()}`;
  for (const payload of [{ name: ' ', teacher: '' }, { name: 'x'.repeat(101) }, { name: 'Física', userId: 'someone-else' }]) {
    assert.equal((await request('POST', '', payload, auth)).statusCode, 400);
  }
  assert.equal((await request('POST', '', { name: ' ' }, auth)).json().message, 'Informe o nome da disciplina.');
  assert.deepEqual((await request('POST', '', { name: ' Física ', teacher: ' Ana ' }, auth)).json().name, 'Física');
  assert.equal((await request('PUT', '/not-a-uuid', { name: 'Física' }, auth)).statusCode, 400);
});

test('RLS independently hides all rows without transaction identity and prevents forging ownership', async () => {
  const alice = `Bearer ${await token('alice')}`;
  const created = (await request('POST', '', { name: 'Álgebra' }, alice)).json();
  assert.deepEqual((await db.query('SELECT id FROM subjects')).rows, []);
  assert.deepEqual((await db.query('SELECT id FROM user_identities')).rows, []);
  await db.exec('BEGIN');
  try {
    await db.query("SELECT set_config('orbit.issuer', $1, true), set_config('orbit.subject', $2, true)", [issuer, 'bob']);
    const bob = await db.query('SELECT id FROM user_identities WHERE external_id = $1', ['bob']);
    await db.query("SELECT set_config('orbit.user_id', $1, true)", [bob.rows[0].id]);
    assert.deepEqual((await db.query('SELECT id FROM subjects WHERE id = $1', [created.id])).rows, []);
    await assert.rejects(db.query("INSERT INTO subjects (name, user_id) VALUES ('Intrusão', $1)", ['00000000-0000-4000-8000-000000000001']), /row-level security/);
  } finally { await db.exec('ROLLBACK'); }
  await request('DELETE', `/${created.id}`, undefined, alice);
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
    response = await app.inject({ method: 'GET', url: '/api/v1/subjects', remoteAddress: '198.51.100.9',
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
