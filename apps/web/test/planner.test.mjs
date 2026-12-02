import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPlan } from '../src/features/workspace/planner.ts';
import { initialWorkspace } from '../src/features/workspace/workspace.ts';

const today = '2026-11-23'; // segunda-feira
const morning = new Date(2026, 10, 23, 7, 0);
const entry = (id, kind, date, extra = {}) => ({ id, kind, title: id, date, subjectId: '', done: false, completedAt: null, createdAt: null,
  time: '', weight: null, grade: null, maxGrade: 10, topics: '', ...extra });
const base = overrides => ({ ...initialWorkspace, focusMinutes: 25, breakMinutes: 5, weeklyGoalMinutes: 350,
  subjects: [{ id: 'fis', name: 'Física', teacher: '' }, { id: 'qui', name: 'Química', teacher: '' }], ...overrides });
const blocks = plan => plan.days.flatMap(day => day.blocks);

test('a near exam gets the first blocks, never after the day before it, with the reason spelled out', () => {
  const plan = readPlan(base({ entries: [entry('P1 Física', 'exam', '2026-11-26', { subjectId: 'fis', weight: 40 }), entry('Lista', 'task', '2026-12-04')] }), today, morning);
  assert.equal(plan.dailyMinutes, 50);
  assert.deepEqual(plan.days[0].blocks.map(block => [block.start, block.title]), [['08:00', 'Estudar para P1 Física'], ['08:30', 'Estudar para P1 Física']]);
  assert.match(plan.days[0].blocks[0].reason, /Prova em 3 dias, peso 40%; 0 min de foco em Física/);
  assert.ok(blocks(plan).filter(block => block.entryId === 'P1 Física').every(block => block.date <= '2026-11-25'));
  assert.ok(blocks(plan).some(block => block.title === 'Lista'));
});

test('blocks avoid classes and timed events with a buffer, and today starts after now', () => {
  const plan = readPlan(base({
    classes: [{ id: 'c', subjectId: 'qui', weekday: 0, start: '08:00', end: '12:00', room: '' }],
    entries: [entry('Monitoria', 'event', today, { time: '13:00' }), entry('Lista', 'task', '2026-11-24')],
  }), today, new Date(2026, 10, 23, 12, 10));
  assert.deepEqual(plan.days[0].blocks.map(block => block.start), ['12:15', '14:15']); // 12:15–12:40 cabe antes da folga do evento das 13h
});

test('the best part of the day leads, overdue tasks come first and what does not fit is reported', () => {
  const plan = readPlan(base({ weeklyGoalMinutes: 175, entries: [
    entry('Atrasada', 'task', '2026-11-20'), entry('P1', 'exam', '2026-11-25', { subjectId: 'fis', weight: 100 }),
  ] }), today, morning, 3);
  assert.equal(plan.days[0].blocks[0].start, '18:00');
  assert.equal(plan.days[0].blocks[0].title, 'Atrasada');
  assert.ok(plan.unplanned.some(item => item.title === 'Estudar para P1'));
});

test('recent focus reduces what an exam still needs, and graded or distant exams are left out', () => {
  const sessions = Array.from({ length: 6 }, (_, index) => ({ endedAt: new Date(2026, 10, 22, 9, index).getTime(), seconds: 1500, subjectId: 'fis', entryId: '' }));
  const plan = readPlan(base({ sessions, entries: [
    entry('P1', 'exam', '2026-11-28', { subjectId: 'fis' }), entry('P0', 'exam', '2026-11-24', { grade: 8 }), entry('Final', 'exam', '2027-01-30'),
  ] }), today, morning);
  assert.deepEqual([...new Set(blocks(plan).map(block => block.title))], ['Estudar para P1']);
  assert.equal(blocks(plan).length, 4); // meta de 240 min (180 + peso padrão 20 × 3) menos 150 min recentes: 90 min em blocos de 25
});

test('a subject with classes and no focus for a week gets a short review', () => {
  const plan = readPlan(base({ classes: [{ id: 'c', subjectId: 'qui', weekday: 2, start: '08:00', end: '10:00', room: '' }] }), today, morning);
  assert.deepEqual(blocks(plan).map(block => [block.title, block.kind]), [['Revisar Química', 'review']]);
  assert.equal(readPlan(base(), '', morning), null);
});

test('an overdue task still gets a block when today has no free time left', () => {
  const plan = readPlan(base({ entries: [entry('Atrasada', 'task', '2026-11-20')] }), today, new Date(2026, 10, 23, 22, 30));
  assert.deepEqual(plan.days[0].blocks, []);
  assert.equal(plan.days[1].blocks[0].title, 'Atrasada');
  assert.equal(plan.days[2].label.charAt(0), 'Q');
});
