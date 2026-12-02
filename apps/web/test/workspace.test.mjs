import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classConflicts, createWorkspace, workspaceKey } from '../src/features/workspace/workspace.ts';
import { readCalendar, readDashboard, readEntries, readNextClass, readReminders, readStudyPlan, readSubjects, readWeek, weekStart } from '../src/features/workspace/agenda.ts';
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
  assert.equal(workspace.pomodoro.read().remaining, 40);
  time.advance(120_000);
  assert.equal(workspace.read().sessions.length, 0);
  assert.equal(workspace.pomodoro.read().remaining, 40);
  workspace.pomodoro.resume();
  time.advance(39_000);
  assert.equal(workspace.pomodoro.read().remaining, 1);
  time.advance(1_000);
  workspace.refresh();
  workspace.pomodoro.pause();
  assert.equal(workspace.read().focus, null);
  assert.deepEqual(load().read().sessions, [{ seconds: 60, endedAt: time.now(), subjectId: '', entryId: '' }]);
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
  assert.deepEqual(restored.read().sessions, [{ seconds: 1500, endedAt: deadline, subjectId: '', entryId: '' }]);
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
  assert.equal(restored.pomodoro.read().remaining, 1470);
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
    assert.deepEqual(workspace.read().sessions, [{ seconds: 60, endedAt: deadline, subjectId: '', entryId: '' }]);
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
});

test('focus reading takes status and countdown from the same snapshot', () => {
  const { workspace, time } = setup();
  workspace.pomodoro.start('focus');
  const running = workspace.read();
  workspace.pomodoro.pause();
  const paused = workspace.read();
  assert.equal(readFocus(running, time.now() + 1000).remaining, running.focus.seconds - 1);
  assert.equal(readFocus(paused, time.now() + 1000).remaining, paused.focus.remaining);
  assert.equal(readFocus(running, time.now()).state, 'running');
  assert.equal(readFocus(paused, time.now()).state, 'paused');
});

test('focus reading is the same interface for idle, running and paused, with the injected clock', () => {
  const { workspace, time } = setup();
  workspace.savePreferences({ name: '', focusMinutes: 2, breakMinutes: 1 });
  assert.deepEqual(workspace.pomodoro.read(), { state: 'idle', mode: 'focus', subjectId: '', entryId: '', nextBreak: 'break', remaining: 120, progress: 100, countdown: '02:00', status: 'Pronto para começar' });
  workspace.pomodoro.start('focus');
  time.jump(30_500);
  const reading = workspace.pomodoro.read();
  assert.deepEqual([reading.state, reading.remaining, reading.countdown], ['running', 90, '01:30']);
  assert.equal(workspace.pomodoro.read(), reading, 'unchanged readings keep their identity');
  workspace.pomodoro.pause();
  assert.deepEqual([workspace.pomodoro.read().status, workspace.pomodoro.read().remaining], ['Pausado', 90]);
});

test('ticks fire once per second only while a session runs and an observer listens', () => {
  const { workspace, time } = setup();
  workspace.savePreferences({ name: '', focusMinutes: 1, breakMinutes: 1 });
  let ticks = 0;
  const stop = workspace.pomodoro.onTick(() => ticks++);
  assert.equal(time.pending(), 0);
  workspace.pomodoro.start('focus');
  time.advance(3_000);
  assert.equal(ticks, 3);
  workspace.pomodoro.pause();
  time.advance(5_000);
  assert.equal(ticks, 3);
  assert.equal(time.pending(), 0);
  workspace.pomodoro.resume();
  stop();
  assert.equal(time.pending(), 0);
});

test('agenda reminders keep overdue tasks and today exams, never past exams or events', () => {
  const { workspace } = setup();
  const save = (kind, title, date) => workspace.saveEntry({ kind, title, date, subjectId: '' });
  save('task', 'Tarefa vencida', '2026-11-20');
  const done = save('task', 'Tarefa concluída', '2026-11-21');
  workspace.toggleTask(done.id);
  save('exam', 'Prova passada', '2026-11-22');
  save('exam', 'Prova de hoje', '2026-11-27');
  save('event', 'Evento de hoje', '2026-11-27');
  save('task', 'Tarefa futura', '2026-11-30');
  assert.deepEqual(readReminders(workspace.read(), '2026-11-27').map(item => item.title), ['Tarefa vencida', 'Prova de hoje']);
  assert.deepEqual(readReminders(workspace.read(), ''), []);
});

test('agenda lists filter by kind, attach subjects and only mark open tasks overdue', () => {
  const { workspace } = setup();
  const subject = workspace.saveSubject({ name: 'Física', teacher: '' });
  workspace.saveEntry({ kind: 'exam', title: 'P1', date: '2026-11-20', subjectId: subject.id });
  workspace.saveEntry({ kind: 'exam', title: 'P2', date: '2026-12-10', subjectId: '' });
  workspace.saveEntry({ kind: 'task', title: 'Lista', date: '2026-11-20', subjectId: subject.id });
  const today = '2026-11-27';
  const exams = readEntries(workspace.read(), 'exam', 'all', today);
  assert.deepEqual(exams.map(item => [item.title, item.subjectName, item.route, item.overdue]),
    [['P1', 'Física', '/exams', false], ['P2', '', '/exams', false]]);
  assert.deepEqual(readEntries(workspace.read(), 'exam', 'past', today).map(item => item.title), ['P1']);
  assert.deepEqual(readEntries(workspace.read(), 'exam', 'upcoming', today).map(item => item.title), ['P2']);
  assert.deepEqual(readEntries(workspace.read(), 'exam', 'upcoming', ''), []);
  assert.equal(readEntries(workspace.read(), 'task', 'pending', today)[0].overdue, true);
  assert.deepEqual(readSubjects(workspace.read()).map(item => [item.name, item.tasks, item.done, item.exams]), [['Física', 1, 0, 1]]);
});

test('agenda calendar starts weeks on Monday and narrows entries to the selected day', () => {
  const { workspace } = setup();
  workspace.saveEntry({ kind: 'event', title: 'Revisão', date: '2027-02-01', subjectId: '' });
  workspace.saveEntry({ kind: 'exam', title: 'Prova', date: '2027-02-28', subjectId: '' });
  workspace.saveEntry({ kind: 'event', title: 'Março', date: '2027-03-01', subjectId: '' });
  const month = readCalendar(workspace.read(), '2027-02', '', '2027-02-28');
  assert.equal(month.cells.length, 28);
  assert.deepEqual([month.cells[0].date, month.cells[0].count, month.cells.at(-1).isToday], ['2027-02-01', 1, true]);
  assert.deepEqual(month.entries.map(item => item.title), ['Revisão', 'Prova']);
  assert.deepEqual(readCalendar(workspace.read(), '2027-02', '2027-02-28', '').entries.map(item => item.title), ['Prova']);
  assert.equal(readCalendar(workspace.read(), '', '', ''), null);
});

test('whatever saveEntry and saveSubject accept survives a reload unchanged', () => {
  const { workspace, load } = setup();
  const subject = workspace.saveSubject({ name: `  ${'N'.repeat(120)} `, teacher: ' Ana ' });
  const entries = [
    workspace.saveEntry({ kind: 'task', title: ' Sem prazo ', date: '', subjectId: subject.id }),
    workspace.saveEntry({ kind: 'exam', title: 'Prova', date: '2026-12-01', subjectId: 'inexistente' }),
    workspace.saveEntry({ kind: 'event', title: 'T'.repeat(200), date: '2026-12-02', subjectId: '' }),
  ];
  workspace.toggleTask(entries[0].id);
  workspace.toggleTask(entries[1].id);
  assert.equal(subject.name.length, 100);
  assert.equal(entries[1].subjectId, '');
  assert.deepEqual(load().read().subjects, workspace.read().subjects);
  assert.deepEqual(load().read().entries, workspace.read().entries);
  assert.deepEqual(load().read().entries.map(item => item.done), [true, false, false]);
  assert.throws(() => workspace.saveEntry({ kind: 'exam', title: 'Sem data', date: '', subjectId: '' }), /data válida/);
  assert.throws(() => workspace.saveSubject({ name: '   ', teacher: '' }), /nome da disciplina/);
});

test('exams keep time, weight, grade, maximum and topics; tasks never carry exam fields', () => {
  const { workspace, load } = setup();
  const exam = workspace.saveEntry({ kind: 'exam', title: 'P1', date: '2026-12-01', subjectId: '', time: '19:30', weight: 40, grade: 8.25, maxGrade: 10, topics: ' limites ' });
  assert.deepEqual([exam.time, exam.weight, exam.grade, exam.maxGrade, exam.topics], ['19:30', 40, 8.25, 10, 'limites']);
  assert.deepEqual(load().read().entries[0], exam);
  const task = workspace.saveEntry({ kind: 'task', title: 'Lista', date: '', subjectId: '', time: '10:00', weight: 50, grade: 9, topics: 'x' });
  assert.deepEqual([task.time, task.weight, task.grade, task.topics], ['', null, null, '']);
  assert.throws(() => workspace.saveEntry({ kind: 'exam', title: 'P2', date: '2026-12-02', subjectId: '', grade: 11, maxGrade: 10 }), /entre 0 e 10/);
  assert.equal(workspace.saveEntry({ kind: 'exam', title: 'P3', date: '2026-12-03', subjectId: '', time: '25:00' }).time, '');
});

test('the configured number of focus sessions earns a long break, which restarts the cycle', () => {
  const { workspace, time } = setup();
  workspace.savePreferences({ name: '', focusMinutes: 1, breakMinutes: 1, longBreakMinutes: 3, cyclesBeforeLongBreak: 2 });
  const stop = workspace.pomodoro.watch();
  const focusThenBreak = () => {
    workspace.pomodoro.start('focus');
    time.advance(60_000);
    workspace.pomodoro.start('break');
    const mode = workspace.read().focus.mode;
    time.advance(workspace.read().focus.seconds * 1000);
    return mode;
  };
  assert.equal(workspace.pomodoro.read().nextBreak, 'break');
  assert.equal(focusThenBreak(), 'break');
  assert.equal(focusThenBreak(), 'long');
  assert.equal(workspace.read().cycle, 0);
  assert.equal(focusThenBreak(), 'break');
  assert.equal(workspace.read().sessions.length, 3);
  stop();
});

test('a focus session can study a task or exam; removing it keeps the session without the link', () => {
  const { workspace, time } = setup();
  workspace.savePreferences({ name: '', focusMinutes: 1, breakMinutes: 1 });
  const subject = workspace.saveSubject({ name: 'Física', teacher: '' });
  const exam = workspace.saveEntry({ kind: 'exam', title: 'P1', date: '2026-12-01', subjectId: subject.id });
  const stop = workspace.pomodoro.watch();
  workspace.pomodoro.start('focus', { subjectId: subject.id, entryId: exam.id });
  assert.equal(workspace.pomodoro.read().entryId, exam.id);
  time.advance(60_000);
  assert.deepEqual(workspace.read().sessions.map(item => [item.subjectId, item.entryId]), [[subject.id, exam.id]]);
  workspace.removeEntry(exam.id);
  assert.deepEqual(workspace.read().sessions.map(item => [item.subjectId, item.entryId]), [[subject.id, '']]);
  stop();
});

test('classes repeat weekly, warn on overlaps and leave with their subject', () => {
  const { workspace, load } = setup();
  const subject = workspace.saveSubject({ name: 'Física', teacher: '' });
  const monday = workspace.saveClass({ subjectId: subject.id, weekday: 0, start: '08:00', end: '10:00', room: ' B-204 ' });
  assert.equal(monday.room, 'B-204');
  assert.throws(() => workspace.saveClass({ subjectId: subject.id, weekday: 0, start: '10:00', end: '09:00', room: '' }), /depois do início/);
  assert.throws(() => workspace.saveClass({ subjectId: 'nope', weekday: 0, start: '10:00', end: '11:00', room: '' }), /disciplina/);
  assert.deepEqual(classConflicts(workspace.read().classes, { weekday: 0, start: '09:30', end: '11:00' }).map(item => item.id), [monday.id]);
  assert.deepEqual(classConflicts(workspace.read().classes, { weekday: 0, start: '10:00', end: '11:00' }), []);
  assert.deepEqual(load().read().classes, [monday]);
  workspace.removeSubject(subject.id);
  assert.deepEqual(workspace.read().classes, []);
});

test('the week reads classes and timed entries on the grid and the next class from now', () => {
  const { workspace } = setup();
  const subject = workspace.saveSubject({ name: 'Física', teacher: '' });
  workspace.saveClass({ subjectId: subject.id, weekday: 2, start: '14:00', end: '16:00', room: 'Lab' });
  workspace.saveEntry({ kind: 'exam', title: 'P1', date: '2026-11-25', subjectId: subject.id, time: '19:00' });
  workspace.saveEntry({ kind: 'task', title: 'Lista', date: '2026-11-25', subjectId: '' });
  assert.equal(weekStart('2026-11-27'), '2026-11-23');
  const week = readWeek(workspace.read(), '2026-11-23', '2026-11-27');
  const wednesday = week.days[2];
  assert.equal(wednesday.date, '2026-11-25');
  assert.deepEqual(wednesday.timed.map(item => [item.kind, item.title, item.start, item.end]), [['class', 'Física', '14:00', '16:00'], ['exam', 'P1', '19:00', '21:00']]);
  assert.deepEqual(wednesday.allDay.map(item => item.title), ['Lista']);
  assert.equal(week.days[4].isToday, true);
  const next = readNextClass(workspace.read(), new Date(2026, 10, 27, 12)); // sexta
  assert.deepEqual([next.subjectName, next.when, next.start], ['Física', 'Quarta', '14:00']);
  assert.equal(readNextClass(workspace.read(), new Date(2026, 10, 25, 15)).when, 'Agora');
  assert.equal(readNextClass(workspace.read(), new Date(2026, 10, 24, 15)).when, 'Amanhã');
});
