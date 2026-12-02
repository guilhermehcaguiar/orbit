import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSubjectInput, subjectLimits } from '../dist/index.js';

test('account subject input is trimmed and teacher defaults to empty', () => {
  assert.deepEqual(checkSubjectInput({ name: '  Física ', teacher: ' Ana ' }), { ok: true, value: { name: 'Física', teacher: 'Ana' } });
  assert.deepEqual(checkSubjectInput({ name: 'Química' }), { ok: true, value: { name: 'Química', teacher: '' } });
  assert.equal(checkSubjectInput({ name: 'x'.repeat(subjectLimits.name) }).ok, true);
});

test('account subject input rejects blank or long names, non-strings and client-supplied fields', () => {
  for (const input of [null, [], 'Física', { name: '   ' }, { name: 'x'.repeat(101) }, { name: 'Física', teacher: 'y'.repeat(101) },
    { name: 7 }, { name: 'Física', teacher: null }, { name: 'Física', userId: 'other' }]) {
    const result = checkSubjectInput(input);
    assert.equal(result.ok, false, JSON.stringify(input));
    assert.equal(typeof result.message, 'string');
  }
  assert.equal(checkSubjectInput({ name: ' ' }).message, 'Informe o nome da disciplina.');
});
