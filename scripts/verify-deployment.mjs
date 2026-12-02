import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

async function verify(origin, revision) {
  const base = new URL(origin);
  assert.equal(base.origin, origin, 'Informe uma origem sem caminho nem barra final.');
  assert.ok(base.protocol === 'https:' || (base.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(base.hostname)),
    'Use HTTPS fora do ambiente local.');
  assert.match(revision, /^[a-f0-9]{40}$/, 'Informe o SHA completo da revisão esperada.');
  const request = path => fetch(new URL(path, base), { redirect: 'error', signal: AbortSignal.timeout(20_000) });

  for (let attempt = 1; ; attempt++) {
    try {
      const readiness = await request('/api/deployment/health');
      assert.equal(readiness.status, 200, 'A verificação de prontidão retornou outro status.');
      const status = await readiness.json();
      assert.equal(status.revision, revision, 'A revisão publicada difere da solicitada.');
      assert.equal(status.database, 'up', 'O banco não passou na verificação.');
      assert.equal((await request('/login')).status, 200, 'A página de login está indisponível.');
      assert.equal((await request('/api/account/workspace')).status, 401, 'O acesso anônimo ao Workspace deve receber HTTP 401.');
      console.log(`Orbit pronto em ${origin}, revisão ${revision}.`);
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      await delay(5000);
    }
  }
}

const [origin, revision] = process.argv.slice(2);
verify(origin, revision).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
