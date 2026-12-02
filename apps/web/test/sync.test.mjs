import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWorkspace } from '../src/features/workspace/workspace.ts';
import { createSync, mergeDocuments } from '../src/features/workspace/sync.ts';
import { clock, storage } from './helpers.mjs';

/** Servidor em memória com a mesma regra de revisão da API. */
function server(initial = { document: null, revision: 0 }) {
  let saved = initial;
  const calls = [];
  return {
    calls,
    current: () => saved,
    remote: {
      async pull() { calls.push('pull'); return structuredClone(saved); },
      async push({ document, revision }) {
        calls.push(`push@${revision}`);
        if (revision !== saved.revision) return { saved: false, document: structuredClone(saved.document ?? {}), revision: saved.revision };
        saved = { document: structuredClone(document), revision: saved.revision + 1 };
        return { saved: true, revision: saved.revision };
      },
    },
  };
}
function device(remote, initialState = { revision: 0, dirty: false }) {
  const time = clock();
  let id = 0;
  const workspace = createWorkspace({ ...time, storage: storage(), uuid: () => `${Math.random().toString(36).slice(2)}-${++id}` });
  let syncState = initialState;
  const sync = createSync({ workspace, remote, state: { read: () => syncState, write: next => { syncState = next; } },
    schedule: (callback, delay) => time.setTimeout(callback, delay), cancel: handle => time.clearTimeout(handle), delay: 1000 });
  return { workspace, sync, time, state: () => syncState };
}
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
async function flush(time) { time.advance(1000); await settle(); await settle(); }

test('a new account uploads the data already in this browser', async () => {
  const api = server();
  const phone = device(api.remote);
  phone.workspace.saveSubject({ name: 'Física', teacher: '' });
  await phone.sync.start();
  assert.equal(api.current().revision, 1);
  assert.deepEqual(api.current().document.subjects.map(item => item.name), ['Física']);
  assert.deepEqual(phone.state(), { revision: 1, dirty: false });
  assert.equal(phone.sync.status(), 'synced');
});

test('subjects saved in the account before synchronisation join the local ones without duplicates', async () => {
  const api = server({ document: { subjects: [{ id: 'db-1', name: 'física', teacher: 'Ana' }, { id: 'db-2', name: 'Química', teacher: '' }] }, revision: 0 });
  const laptop = device(api.remote);
  laptop.workspace.saveSubject({ name: 'Física', teacher: '' });
  await laptop.sync.start();
  assert.deepEqual(laptop.workspace.read().subjects.map(item => item.name).sort(), ['Física', 'Química']);
});

test('another device adopts the account document and every later edit is pushed after a short pause', async () => {
  const api = server();
  const laptop = device(api.remote);
  laptop.workspace.saveSubject({ name: 'Cálculo', teacher: '' });
  await laptop.sync.start();
  const phone = device(api.remote);
  await phone.sync.start();
  assert.deepEqual(phone.workspace.read().subjects.map(item => item.name), ['Cálculo']);
  assert.equal(phone.state().dirty, false);
  phone.workspace.saveEntry({ kind: 'task', title: 'Lista 1', date: '', subjectId: '' });
  assert.equal(phone.state().dirty, true);
  assert.equal(api.current().revision, 1);
  await flush(phone.time);
  assert.equal(api.current().revision, 2);
  assert.equal(phone.state().dirty, false);
  await laptop.sync.refresh();
  assert.deepEqual(laptop.workspace.read().entries.map(item => item.title), ['Lista 1']);
});

test('concurrent edits on two devices are merged by record instead of one overwriting the other', async () => {
  const api = server();
  const laptop = device(api.remote);
  await laptop.sync.start();
  const phone = device(api.remote);
  await phone.sync.start();
  laptop.workspace.saveEntry({ kind: 'task', title: 'Do notebook', date: '', subjectId: '' });
  phone.workspace.saveEntry({ kind: 'task', title: 'Do celular', date: '', subjectId: '' });
  await flush(laptop.time);
  await flush(phone.time);
  assert.ok(api.calls.includes('push@1'));
  assert.deepEqual(api.current().document.entries.map(item => item.title).sort(), ['Do celular', 'Do notebook']);
  await laptop.sync.refresh();
  assert.equal(laptop.workspace.read().entries.length, 2);
});

test('offline edits stay pending and are sent when the account answers again', async () => {
  const api = server();
  let online = true;
  const flaky = { pull: () => online ? api.remote.pull() : Promise.reject(new TypeError('offline')),
    push: save => online ? api.remote.push(save) : Promise.reject(new TypeError('offline')) };
  const tablet = device(flaky);
  await tablet.sync.start();
  online = false;
  tablet.workspace.saveSubject({ name: 'História', teacher: '' });
  await flush(tablet.time);
  assert.equal(tablet.sync.status(), 'offline');
  assert.equal(tablet.state().dirty, true);
  online = true;
  await tablet.sync.refresh();
  assert.equal(tablet.sync.status(), 'synced');
  assert.deepEqual(api.current().document.subjects.map(item => item.name), ['História']);
});

test('a device reopened with pending edits on an outdated revision merges before sending', async () => {
  const api = server({ document: { subjects: [{ id: 'a', name: 'Arte', teacher: '' }] }, revision: 4 });
  const old = device(api.remote, { revision: 3, dirty: true });
  old.workspace.saveSubject({ name: 'Biologia', teacher: '' });
  await old.sync.start();
  assert.equal(api.current().revision, 5);
  assert.deepEqual(api.current().document.subjects.map(item => item.name).sort(), ['Arte', 'Biologia']);
});

test('merge keeps this device version for the same record and unions sessions', () => {
  const merged = mergeDocuments(
    { name: 'Local', entries: [{ id: '1', title: 'novo' }], sessions: [{ endedAt: 1, seconds: 60 }] },
    { name: 'Remoto', entries: [{ id: '1', title: 'velho' }, { id: '2', title: 'outro' }], sessions: [{ endedAt: 1, seconds: 60 }, { endedAt: 2, seconds: 60 }] });
  assert.equal(merged.name, 'Local');
  assert.deepEqual(merged.entries.map(item => item.title).sort(), ['novo', 'outro']);
  assert.equal(merged.sessions.length, 2);
});
