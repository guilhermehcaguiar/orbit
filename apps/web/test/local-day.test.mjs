import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLocalDay } from '../src/features/workspace/local-day.ts';
import { clock } from './helpers.mjs';

test('midnight notifies all consumers and crosses month and year boundaries', () => {
  for (const [year, month, day, next] of [[2026, 10, 30, '2026-12-01'], [2026, 11, 31, '2027-01-01'], [2028, 1, 28, '2028-02-29']]) {
    const time = clock(new Date(year, month, day, 23, 59, 59).getTime());
    const localDay = createLocalDay(time);
    const seen = [];
    const first = localDay.subscribe(() => seen.push(localDay.read()));
    const second = localDay.subscribe(() => seen.push(localDay.read()));
    assert.equal(time.pending(), 1);
    time.advance(1000);
    assert.deepEqual(seen, [next, next]);
    first();
    assert.equal(time.pending(), 1);
    second();
    assert.equal(time.pending(), 0);
    assert.equal(time.subscriptions(), 0);
  }
});

test('returning from a suspended tab refreshes once and reschedules midnight', () => {
  const time = clock(new Date(2026, 10, 27, 23).getTime());
  const day = createLocalDay(time);
  let changes = 0;
  const stop = day.subscribe(() => changes++);
  time.jump(3 * 24 * 60 * 60_000);
  time.resume();
  time.resume();
  assert.equal(changes, 1);
  assert.equal(day.read(), '2026-11-30');
  assert.equal(time.pending(), 1);
  time.advance(60 * 60_000);
  assert.equal(day.read(), '2026-12-01');
  assert.equal(changes, 2);
  stop();
});

test('same-day resume is silent; remount and backwards clock adjustments use the current date', () => {
  const time = clock(new Date(2026, 10, 27, 12).getTime());
  const day = createLocalDay(time);
  let changes = 0;
  let stop = day.subscribe(() => changes++);
  time.resume();
  assert.equal(changes, 0);
  time.jump(-24 * 60 * 60_000);
  time.resume();
  assert.equal(changes, 1);
  assert.equal(day.read(), '2026-11-26');
  stop();
  stop = day.subscribe(() => changes++);
  assert.equal(time.subscriptions(), 1);
  time.advance(12 * 60 * 60_000);
  assert.equal(day.read(), '2026-11-27');
  assert.equal(changes, 2);
  stop();
});
