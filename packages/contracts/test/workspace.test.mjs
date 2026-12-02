import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkWorkspaceSave, workspaceDocumentLimit } from '../dist/index.js';

test('a workspace save carries an object document and a non-negative integer base revision', () => {
  assert.deepEqual(checkWorkspaceSave({ document: { subjects: [] }, revision: 0 }), { ok: true, value: { document: { subjects: [] }, revision: 0 } });
  for (const input of [null, [], { document: [], revision: 0 }, { document: {}, revision: -1 }, { document: {}, revision: 1.5 },
    { document: {}, revision: '1' }, { document: {}, revision: 1, userId: 'other' }, { revision: 1 }]) {
    assert.equal(checkWorkspaceSave(input).ok, false, JSON.stringify(input));
  }
});

test('a workspace save above the storage limit is refused with a readable message', () => {
  const result = checkWorkspaceSave({ document: { notes: 'x'.repeat(workspaceDocumentLimit) }, revision: 3 });
  assert.equal(result.ok, false);
  assert.match(result.message, /limite/);
});
