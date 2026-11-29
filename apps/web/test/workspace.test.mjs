import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWorkspace, workspaceKey } from '../src/features/workspace/workspace.ts';
import { readDashboard, readStatistics, readStudyPlan } from '../src/features/workspace/workspace-reads.ts';
import { readFocus } from '../src/features/workspace/pomodoro.ts';
import { clock, storage } from './helpers.mjs';

function setup() {
  const time = clock();
  const disk = storage();
  let id = 0;
  const load = () => createWorkspace({ ...time, storage: disk, uuid: () => String(++id) });
  return { time, disk, load, workspace: load() };
}
const record = (kind, subjectId = '') => ({ kind, subjectId, title: 'Estudar limites', date: '2026-11-28' });

test('removing a subject retains tasks, exams and events without dangling references, including after reload', () => {
  const { workspace, load } = setup();
  const subject = workspace.saveSubject({ name: ' Cálculo ', teacher: ' Ana ' });
  for (const kind of ['task', 'exam', 'event']) workspace.saveEntry(record(kind, subject.id));
  workspace.removeSubject(subject.id);
  const restored = load().read();
  assert.equal(restored.subjects.length, 0);
  assert.equal(restored.entries.length, 3);
  assert.ok(restored.entries.every(entry => entry.subjectId === ''));
});

test('task edits preserve completion; reopening and removal persist', () => {
  const { workspace, load } = setup();
  const task = workspace.saveEntry(record('task'));
  workspace.toggleTask(task.id);
  workspace.saveEntry({ ...task, title: 'Novo título' });
  assert.equal(load().read().entries[0].done, true);
  workspace.toggleTask(task.id);
  assert.equal(load().read().entries[0].done, false);
  workspace.removeEntry(task.id);
  assert.deepEqual(load().read().entries, []);
});

test('subject edits retain identity; deleted records cannot be resurrected by stale editors', () => {
  const { workspace } = setup();
  const subject = workspace.saveSubject({ name: 'Cálculo', teacher: '' });
  workspace.saveSubject({ ...subject, teacher: 'Ana' });
  assert.equal(workspace.read().subjects[0].teacher, 'Ana');
  const task = workspace.saveEntry(record('task', subject.id));
  workspace.removeSubject(subject.id);
  assert.throws(() => workspace.saveSubject(subject), /removida/);
  workspace.removeEntry(task.id);
  assert.throws(() => workspace.saveEntry(task), /removido/);
});

test('invalid links are detached and only tasks can change completion', () => {
  const { workspace } = setup();
  const exam = workspace.saveEntry(record('exam', 'missing'));
  workspace.toggleTask(exam.id);
  assert.equal(workspace.read().entries[0].subjectId, '');
  assert.equal(workspace.read().entries[0].done, false);
  assert.throws(() => workspace.saveEntry({ ...exam, kind: 'task' }), /tipo/);
});

test('validation applies through the module interface, not only HTML inputs', () => {
  const { workspace } = setup();
  assert.throws(() => workspace.saveSubject({ name: ' ', teacher: '' }), /nome/);
  assert.throws(() => workspace.saveEntry({ ...record('task'), title: ' ' }), /título/);
  for (const date of ['', '2026-02-30', 'invalid']) {
    assert.throws(() => workspace.saveEntry({ ...record('exam'), date }), /data/);
  }
  assert.equal(workspace.saveEntry({ ...record('task'), date: '' }).date, '');
  assert.throws(() => workspace.savePreferences({ name: '', focusMinutes: 0, breakMinutes: 5 }), /durações/);
  assert.throws(() => workspace.savePreferences({ name: '', focusMinutes: 1.5, breakMinutes: 5 }), /durações/);
});

test('reload sanitizes malformed persisted records without discarding valid neighbors', () => {
  const { disk, load } = setup();
  disk.setItem(workspaceKey, JSON.stringify({
    name: 12, focusMinutes: -5, breakMinutes: '5',
    subjects: [null, { id: 's', name: 'Cálculo', teacher: '' }, { id: 's', name: 'Duplicada' }],
    entries: [null, { id: 'good', ...record('task', 'missing'), done: true }, { id: 'bad', ...record('exam'), date: '2026-02-30' }],
    sessions: [null, { endedAt: 12, seconds: -1 }, { endedAt: 12, seconds: 60 }],
    focus: { mode: 'focus', seconds: 60, remaining: 100, endsAt: null },
  }));
  const restored = load().read();
  assert.equal(restored.focusMinutes, 25);
  assert.equal(restored.breakMinutes, 5);
  assert.equal(restored.name, '');
  assert.equal(restored.subjects.length, 1);
  assert.equal(restored.entries.length, 1);
  assert.equal(restored.entries[0].subjectId, '');
  assert.equal(restored.entries[0].done, true);
  assert.equal(restored.sessions.length, 1);
  assert.equal(restored.focus, null);
});

test('invalid JSON and null do not crash a new session', () => {
  const { disk, load } = setup();
  for (const raw of ['{broken', 'null', '42']) {
    disk.setItem(workspaceKey, raw);
    assert.deepEqual(load().read().entries, []);
  }
});

test('storage failures retain edits in memory, notify callers and can recover on a later write', () => {
  const { workspace, disk, load } = setup();
  let changes = 0;
  const unsubscribe = workspace.subscribe(() => changes++);
  disk.failWrites(true);
  workspace.saveSubject({ name: 'Cálculo', teacher: '' });
  assert.equal(workspace.isMemoryOnly(), true);
  assert.equal(workspace.read().subjects.length, 1);
  assert.equal(changes, 1);
  disk.failWrites(false);
  workspace.savePreferences({ name: 'Ana', focusMinutes: 30, breakMinutes: 5 });
  assert.equal(workspace.isMemoryOnly(), false);
  assert.equal(load().read().subjects.length, 1);
  unsubscribe();
});

test('external storage refresh observes another workspace and clearing data', () => {
  const { workspace, load, disk } = setup();
  const other = load();
  other.saveSubject({ name: 'Física', teacher: '' });
  workspace.refresh();
  assert.equal(workspace.read().subjects[0].name, 'Física');
  disk.setItem(workspaceKey, '');
  workspace.refresh();
  assert.equal(workspace.read().subjects.length, 0);
});

test('focus pause/resume excludes paused time and records one completed session', () => {
  const { workspace, time, load } = setup();
  workspace.savePreferences({ name: '', focusMinutes: 1, breakMinutes: 1 });
  const stop = workspace.pomodoro.watch();
  workspace.pomodoro.start('focus');
  time.advance(20_000);
  workspace.pomodoro.pause();
  assert.equal(workspace.pomodoro.remaining(), 40);
  time.advance(120_000);
  assert.equal(workspace.read().sessions.length, 0);
  assert.equal(workspace.pomodoro.remaining(), 40);
  workspace.pomodoro.resume();
  time.advance(39_000);
  assert.equal(workspace.pomodoro.remaining(), 1);
  time.advance(1_000);
  workspace.refresh();
  workspace.pomodoro.pause();
  assert.equal(workspace.read().focus, null);
  assert.deepEqual(load().read().sessions, [{ seconds: 60, endedAt: time.now() }]);
  stop();
  assert.equal(time.pending(), 0);
});

test('breaks and cancelled focus never create study history', () => {
  const { workspace, time } = setup();
  workspace.savePreferences({ name: '', focusMinutes: 1, breakMinutes: 1 });
  const stop = workspace.pomodoro.watch();
  workspace.pomodoro.start('break');
  time.advance(60_000);
  assert.equal(workspace.read().focus, null);
  workspace.pomodoro.start('focus');
  time.advance(30_000);
  workspace.pomodoro.cancel();
  time.advance(60_000);
  assert.deepEqual(workspace.read().sessions, []);
  stop();
});

test('reopening an expired session settles it once, at its original deadline', () => {
  const { workspace, time, load } = setup();
  workspace.pomodoro.start('focus');
  const deadline = workspace.read().focus.endsAt;
  time.jump(30 * 60_000);
  const restored = load();
  const stop = restored.pomodoro.watch();
  restored.refresh();
  workspace.refresh();
  assert.deepEqual(restored.read().sessions, [{ seconds: 1500, endedAt: deadline }]);
  assert.equal(workspace.read().sessions.length, 1);
  stop();
});

test('a paused session survives reload and preferences do not change an active duration', () => {
  const { workspace, time, load } = setup();
  workspace.pomodoro.start('focus');
  time.jump(30_000);
  workspace.pomodoro.pause();
  const restored = load();
  restored.savePreferences({ name: '', focusMinutes: 10, breakMinutes: 1 });
  assert.equal(restored.pomodoro.remaining(), 1470);
  restored.pomodoro.start('break');
  assert.equal(restored.read().focus.mode, 'focus');
  restored.pomodoro.resume();
  assert.equal(restored.read().focus.endsAt, time.now() + 1470_000);
});

test('expired pause/cancel and delayed timer wakeups preserve completed focus', () => {
  for (const action of ['pause', 'cancel', 'refresh']) {
    const { workspace, time } = setup();
    workspace.savePreferences({ name: '', focusMinutes: 1, breakMinutes: 1 });
    const stop = workspace.pomodoro.watch();
    workspace.pomodoro.start('focus');
    const deadline = workspace.read().focus.endsAt;
    time.jump(120_000);
    workspace.pomodoro[action]();
    assert.equal(workspace.read().focus, null);
    assert.deepEqual(workspace.read().sessions, [{ seconds: 60, endedAt: deadline }]);
    stop();
  }
});

test('multiple mounted observers share one focus deadline and release it after the last unmount', () => {
  const { workspace, time } = setup();
  const first = workspace.pomodoro.watch();
  const second = workspace.pomodoro.watch();
  workspace.pomodoro.start('focus');
  assert.equal(time.pending(), 1);
  first();
  assert.equal(time.pending(), 1);
  second();
  assert.equal(time.pending(), 0);
  const remount = workspace.pomodoro.watch();
  assert.equal(time.pending(), 1);
  time.advance(1500_000);
  assert.equal(workspace.read().sessions.length, 1);
  remount();
});

test('workspace reads preserve distinct deadline rules over a local year boundary', () => {
  const { workspace } = setup();
  const save = (kind, title, date) => workspace.saveEntry({ kind, title, date, subjectId: '' });
  save('task', 'Sem prazo', '');
  save('task', 'Atrasada', '2026-12-30');
  const done = save('task', 'Concluída', '2026-12-31');
  workspace.toggleTask(done.id);
  save('exam', 'Prova', '2027-01-01');
  save('event', 'Evento', '2027-01-02');
  const today = '2026-12-31';
  const dashboard = readDashboard(workspace.read(), today);
  assert.equal(dashboard.pendingTasks, 2);
  assert.deepEqual(dashboard.upcoming.map(item => item.title), ['Prova', 'Evento']);
  assert.deepEqual(dashboard.week.slice(0, 3).map(day => [day.key, day.count]),
    [['2026-12-31', 0], ['2027-01-01', 1], ['2027-01-02', 1]]);
  assert.deepEqual(readStudyPlan(workspace.read(), today).map(item => item.title), ['Atrasada', 'Prova', 'Sem prazo']);
  const endedAt = new Date('2026-12-31T23:59:59').valueOf();
  const statistics = readStatistics({ ...workspace.read(), sessions: [{ endedAt, seconds: 120 }] }, '2027-01-01');
  assert.equal(statistics.completed, 1);
  assert.equal(statistics.recent.at(-2).minutes, 2);
  assert.equal(statistics.recent.at(-1).minutes, 0);
});

test('focus reading takes status and countdown from the same snapshot', () => {
  const { workspace, time } = setup();
  workspace.pomodoro.start('focus');
  const running = workspace.read();
  workspace.pomodoro.pause();
  const paused = workspace.read();
  assert.equal(readFocus(running, time.now() + 1000).remaining, running.focus.seconds - 1);
  assert.equal(readFocus(paused, time.now() + 1000).remaining, paused.focus.remaining);
  assert.equal(readFocus(running, time.now()).running, true);
  assert.equal(readFocus(paused, time.now()).running, false);
});
