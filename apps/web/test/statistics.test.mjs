import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, readStatistics } from '../src/features/workspace/statistics.ts';
import { createWorkspace, initialWorkspace } from '../src/features/workspace/workspace.ts';
import { clock, storage } from './helpers.mjs';

const today = '2026-11-27'; // sexta-feira
const at = (date, hour, minute = 0) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, hour, minute).getTime(); };
// Sessão de foco que termina em `date` às `hour`h, com `minutes` minutos.
const session = (date, hour, minutes, subjectId = '') => ({ endedAt: at(date, hour), seconds: minutes * 60, subjectId });
const task = (id, date, extra = {}) => ({ id, kind: 'task', title: id, date, subjectId: '', done: false, completedAt: null, createdAt: null, ...extra });
const base = (overrides = {}) => ({ ...initialWorkspace, subjects: [{ id: 'fis', name: 'Física', teacher: '' }, { id: 'qui', name: 'Química', teacher: '' }], ...overrides });

test('focus totals compare with the previous period of equal length and build daily series', () => {
  const stats = readStatistics(base({ sessions: [
    session(today, 21, 50, 'fis'), session('2026-11-25', 21, 25, 'fis'), session('2026-11-21', 21, 25),
    session('2026-11-19', 21, 25), session('2026-11-02', 10, 60),
  ] }), today, 7);
  assert.deepEqual(stats.period, { days: 7, from: '2026-11-21', to: today });
  assert.equal(stats.focus.minutes, 100);
  assert.equal(stats.focus.previousMinutes, 25);
  assert.equal(stats.focus.delta, 300);
  assert.equal(stats.focus.sessions, 3);
  assert.equal(stats.focus.averageSession, 33);
  assert.equal(stats.focus.activeDays, 3);
  assert.equal(stats.focus.series.length, 7);
  assert.deepEqual(stats.focus.series.map(day => day.minutes), [25, 0, 0, 0, 25, 0, 50]);
  assert.deepEqual(stats.distribution.map(row => [row.name, row.minutes, row.share]), [['Física', 75, 75], ['Sem disciplina', 25, 25]]);
});

test('twelve week period groups focus by week and the weekly goal counts from Monday', () => {
  const stats = readStatistics(base({ weeklyGoalMinutes: 200, sessions: [session('2026-11-23', 9, 100), session('2026-11-22', 9, 40)] }), today, 84);
  assert.equal(stats.focus.series.length, 12);
  assert.equal(stats.focus.series.at(-1).end, today);
  assert.equal(stats.focus.series.at(-1).minutes, 140); // semana móvel de 21 a 27/11
  assert.deepEqual([stats.goal.weekMinutes, stats.goal.percent, stats.goal.remainingDays], [100, 50, 3]);
});

test('streaks count consecutive days ending today or yesterday and keep the best run', () => {
  const days = ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-24', '2026-11-25', '2026-11-26'];
  const stats = readStatistics(base({ sessions: days.map(date => session(date, 8, 25)) }), today, 30);
  assert.deepEqual(stats.focus.streak, { current: 3, best: 4 });
  assert.ok(stats.insights.some(item => item.title === 'Sequência de 3 dias estudando'));
});

test('rhythm places sessions by start time and names the most productive slot', () => {
  const stats = readStatistics(base({ sessions: [session('2026-11-24', 20, 50), session('2026-11-17', 21, 50), session('2026-11-25', 10, 25)] }), today, 30);
  assert.equal(stats.rhythm.cells[1][3], 100); // terça à noite
  assert.equal(stats.rhythm.cells[2][1], 25); // quarta pela manhã
  assert.deepEqual(stats.rhythm.best, { weekday: 1, part: 3, minutes: 100 });
  assert.ok(stats.insights.some(item => item.title === 'Você rende mais às terças à noite'));
});

test('task metrics use completion time for throughput and punctuality', () => {
  const stats = readStatistics(base({ entries: [
    task('no prazo', '2026-11-26', { done: true, completedAt: at('2026-11-25', 18) }),
    task('atrasada entregue', '2026-11-20', { done: true, completedAt: at('2026-11-24', 18) }),
    task('sem prazo', '', { done: true, completedAt: at('2026-11-26', 18) }),
    task('antiga', '2026-10-01', { done: true, completedAt: at('2026-10-01', 18) }),
    task('vencida', '2026-11-20', { subjectId: 'qui' }),
    task('futura', '2026-12-10'),
  ] }), today, 7);
  assert.deepEqual(stats.tasks, { completed: 3, previousCompleted: 0, onTimeRate: 50, completionRate: 67, overdue: 1, pending: 2 });
  assert.equal(stats.subjects.find(row => row.id === 'qui').overdue, 1);
  assert.ok(stats.insights.some(item => item.title === '1 tarefa atrasada' && item.detail.includes('Química')));
});

test('exam readiness weighs recent subject focus and pending tasks, and leads the insights when critical', () => {
  const stats = readStatistics(base({
    entries: [
      { ...task('P1 Física', '2026-12-01'), kind: 'exam', subjectId: 'fis' },
      { ...task('P1 Química', '2026-12-20'), kind: 'exam', subjectId: 'qui' },
      { ...task('Prova distante', '2027-03-01'), kind: 'exam' },
    ],
    sessions: [session('2026-11-20', 9, 30, 'fis'), session('2026-11-26', 9, 60, 'qui')],
  }), today, 30);
  assert.deepEqual(stats.exams.map(exam => [exam.title, exam.daysUntil, exam.focus14, exam.readiness]),
    [['P1 Física', 4, 30, 'critical'], ['P1 Química', 23, 60, 'good']]);
  assert.equal(stats.insights[0].title, 'P1 Física em 4 dias');
  assert.match(stats.insights[0].detail, /Só 30 min de foco em Física/);
  assert.deepEqual(stats.subjects.find(row => row.id === 'fis').nextExam, { title: 'P1 Física', daysUntil: 4 });
});

test('empty workspace explains how to start and unknown day returns nothing', () => {
  const stats = readStatistics(base(), today, 7);
  assert.equal(stats.focus.minutes, 0);
  assert.equal(stats.tasks.onTimeRate, null);
  assert.deepEqual(stats.insights.map(item => item.title), ['Nenhuma sessão de foco no período']);
  assert.equal(readStatistics(base(), '', 7), null);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('the workspace records completion time, creation time and the subject of each focus session', () => {
  const time = clock();
  const workspace = createWorkspace({ ...time, storage: storage(), uuid: (() => { let id = 0; return () => String(++id); })() });
  const subject = workspace.saveSubject({ name: 'Física', teacher: '' });
  const created = workspace.saveEntry({ kind: 'task', title: 'Lista', date: '', subjectId: '' });
  assert.equal(created.createdAt, time.now());
  time.jump(60_000);
  workspace.toggleTask(created.id);
  assert.equal(workspace.read().entries[0].completedAt, time.now());
  workspace.saveEntry({ ...created, title: 'Lista revisada' });
  assert.deepEqual([workspace.read().entries[0].createdAt, workspace.read().entries[0].completedAt], [created.createdAt, time.now()]);
  workspace.toggleTask(created.id);
  assert.equal(workspace.read().entries[0].completedAt, null);
  workspace.savePreferences({ name: '', focusMinutes: 1, breakMinutes: 1, weeklyGoalMinutes: 120 });
  assert.equal(workspace.read().weeklyGoalMinutes, 120);
  const stop = workspace.pomodoro.watch();
  workspace.pomodoro.start('focus', { subjectId: subject.id });
  time.advance(60_000);
  assert.equal(workspace.read().sessions[0].subjectId, subject.id);
  workspace.removeSubject(subject.id);
  assert.equal(workspace.read().sessions[0].subjectId, '');
  stop();
});

test('exam results average on a 0 to 10 scale, weighted when weights exist, with focus before each exam', () => {
  const exam = (id, subjectId, date, grade, maxGrade, weight) => ({ ...task(id, date), kind: 'exam', subjectId, grade, maxGrade, weight, time: '', topics: '' });
  const stats = readStatistics(base({
    entries: [exam('P1 Física', 'fis', '2026-11-10', 4, 10, 40), exam('P2 Física', 'fis', '2026-11-24', 80, 100, 60),
      exam('P1 Química', 'qui', '2026-11-20', 9, 10, null), exam('P2 Química', 'qui', '2026-11-26', 7, 10, null), exam('Sem nota', 'qui', '2026-12-05', null, 10, null)],
    sessions: [session('2026-11-22', 20, 150, 'fis'), session('2026-11-25', 20, 30, 'qui'), session('2026-11-19', 20, 130, 'qui')],
  }), today, 30);
  assert.equal(stats.subjects.find(row => row.id === 'fis').average, 6.4); // 4*0.4 + 8*0.6
  assert.equal(stats.subjects.find(row => row.id === 'qui').average, 8);
  assert.deepEqual(stats.grades.results.map(result => [result.title, result.score, result.focusBefore]),
    [['P2 Química', 7, 160], ['P2 Física', 8, 150], ['P1 Química', 9, 130], ['P1 Física', 4, 0]]);
  assert.equal(stats.grades.average, 7);
});

test('a subject below 6 and a clear focus-to-grade gap become insights', () => {
  const exam = (id, subjectId, date, grade) => ({ ...task(id, date), kind: 'exam', subjectId, grade, maxGrade: 10, weight: null, time: '', topics: '' });
  const stats = readStatistics(base({
    entries: [exam('A', 'fis', '2026-11-05', 4), exam('B', 'fis', '2026-11-12', 5), exam('C', 'qui', '2026-11-20', 9)],
    sessions: [session('2026-11-18', 20, 150, 'qui'), session(today, 20, 25)],
  }), today, 30);
  assert.ok(stats.insights.some(item => item.title === 'Média 4,5 em Física'));
  assert.ok(stats.insights.some(item => item.title === 'Com 2h ou mais de foco antes, sua nota média é 9'));
});
