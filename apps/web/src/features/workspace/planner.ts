import { atLocalNoon, localDate } from './local-day.ts';
import type { Workspace } from './workspace.ts';

/**
 * Planejador por regras (ADR-005): distribui blocos de foco pelos próximos sete dias.
 *
 * 1. Demandas: provas dos próximos 21 dias (mais minutos quanto maior o peso e menor o preparo recente),
 *    tarefas abertas com prazo em 14 dias ou atrasadas, tarefas sem prazo e revisão de disciplinas sem foco há uma semana.
 * 2. Cada dia recebe a meta semanal dividida por sete, em blocos do tamanho do Pomodoro, entregues primeiro
 *    às demandas mais urgentes, com no máximo dois blocos da mesma demanda por dia.
 * 3. Os blocos ocupam horários livres entre 8h e 22h, fora das aulas e dos compromissos com horário,
 *    começando pela parte do dia em que o estudante mais rende.
 */

export type PlanKind = 'exam' | 'task' | 'review';
export interface PlanBlock { id: string; date: string; start: string; end: string; kind: PlanKind; title: string; subjectId: string; entryId: string; reason: string }
interface Demand { key: string; kind: PlanKind; title: string; subjectId: string; entryId: string; minutes: number; due: string; score: number; reason: string; overdue: boolean }

const dayStart = 8 * 60;
const dayEnd = 22 * 60;
const toMinutes = (time: string) => { const [hours, mins] = time.split(':').map(Number) as [number, number]; return hours * 60 + mins; };
const toTime = (value: number) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const shift = (date: string, days: number) => { const noon = atLocalNoon(date); noon.setDate(noon.getDate() + days); return localDate(noon); };
const between = (from: string, to: string) => Math.round((atLocalNoon(to).getTime() - atLocalNoon(from).getTime()) / 86_400_000);
const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);
const plural = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

function demands(workspace: Workspace, today: string): Demand[] {
  const { entries, sessions, subjects, classes } = workspace;
  const names = new Map(subjects.map(subject => [subject.id, subject.name]));
  const sessionDay = (endedAt: number) => localDate(new Date(endedAt));
  const focusOn = (match: (session: Workspace['sessions'][number]) => boolean, days: number) => Math.floor(sessions
    .filter(session => match(session) && sessionDay(session.endedAt) >= shift(today, -(days - 1)) && sessionDay(session.endedAt) <= today)
    .reduce((sum, session) => sum + session.seconds, 0) / 60);
  const list: Demand[] = [];

  for (const exam of entries.filter(item => item.kind === 'exam' && item.grade === null && item.date > today && between(today, item.date) <= 21)) {
    const days = between(today, exam.date);
    const done = focusOn(session => session.entryId === exam.id || (exam.subjectId !== '' && session.subjectId === exam.subjectId), 14);
    const target = 180 + Math.round((exam.weight ?? 20) * 3);
    const minutes = Math.max(0, target - done);
    if (!minutes) continue;
    const subject = names.get(exam.subjectId);
    list.push({ key: exam.id, kind: 'exam', title: `Estudar para ${exam.title}`, subjectId: exam.subjectId, entryId: exam.id, minutes, due: shift(exam.date, -1),
      score: 100 / days + (exam.weight ?? 20) / 10, overdue: false,
      reason: `Prova em ${plural(days, 'dia', 'dias')}${exam.weight !== null ? `, peso ${exam.weight}%` : ''}; ${done} min de foco${subject ? ` em ${subject}` : ''} nas últimas duas semanas.` });
  }

  for (const task of entries.filter(item => item.kind === 'task' && !item.done)) {
    const overdue = task.date !== '' && task.date < today;
    if (task.date && !overdue && between(today, task.date) > 14) continue;
    const minutes = Math.max(0, 50 - focusOn(session => session.entryId === task.id, 60));
    if (!minutes) continue;
    const days = task.date ? between(today, task.date) : null;
    list.push({ key: task.id, kind: 'task', title: task.title, subjectId: task.subjectId, entryId: task.id, minutes,
      due: overdue || !task.date ? shift(today, 6) : task.date, overdue,
      score: overdue ? 200 : days === null ? 1 : 60 / (days + 1),
      reason: overdue ? `Atrasada desde ${atLocalNoon(task.date).toLocaleDateString('pt-BR')}.` : days === null ? 'Tarefa sem prazo.' : days === 0 ? 'Prazo hoje.' : `Prazo em ${plural(days, 'dia', 'dias')}.` });
  }

  for (const subject of subjects) {
    const busy = list.some(item => item.subjectId === subject.id);
    const hasClasses = classes.some(slot => slot.subjectId === subject.id);
    if (busy || !hasClasses || focusOn(session => session.subjectId === subject.id, 7) > 0) continue;
    list.push({ key: `review-${subject.id}`, kind: 'review', title: `Revisar ${subject.name}`, subjectId: subject.id, entryId: '', minutes: 25, due: shift(today, 6),
      score: 2, overdue: false, reason: 'Sem sessões de foco nesta disciplina há uma semana; uma revisão curta fixa o conteúdo das aulas.' });
  }
  return list.sort((a, b) => b.score - a.score);
}

/** Intervalos livres do dia, fora das aulas e dos compromissos com horário (com 15 min de folga) e, hoje, do que já passou. */
function freeWindows(workspace: Workspace, date: string, earliest: number) {
  const weekday = (atLocalNoon(date).getDay() + 6) % 7;
  const busy = [
    ...workspace.classes.filter(slot => slot.weekday === weekday).map(slot => [toMinutes(slot.start) - 15, toMinutes(slot.end) + 15] as const),
    ...workspace.entries.filter(item => item.date === date && item.time && item.kind !== 'task')
      .map(item => [toMinutes(item.time) - 15, toMinutes(item.time) + (item.kind === 'exam' ? 120 : 60) + 15] as const),
  ].sort((a, b) => a[0] - b[0]);
  const windows: [number, number][] = [];
  let cursor = Math.max(dayStart, earliest);
  for (const [from, to] of busy) {
    if (from > cursor) windows.push([cursor, Math.min(from, dayEnd)]);
    cursor = Math.max(cursor, to);
  }
  if (cursor < dayEnd) windows.push([cursor, dayEnd]);
  return windows.filter(([from, to]) => to - from > 0);
}

export function readPlan(workspace: Workspace, today: string, now: Date, preferredPart: number | null = null) {
  if (!today) return null;
  const block = workspace.focusMinutes;
  const gap = workspace.breakMinutes;
  const daily = Math.max(block, Math.ceil(workspace.weeklyGoalMinutes / 7 / block) * block);
  const queue = demands(workspace, today).map(item => ({ ...item, left: item.minutes }));
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const days = Array.from({ length: 7 }, (_, offset) => {
    const date = shift(today, offset);
    const earliest = offset === 0 ? Math.ceil((nowMinutes + 5) / 15) * 15 : 0;
    // Começa pela parte do dia em que o estudante mais rende, depois segue pelos demais horários livres.
    const preferredFrom = preferredPart === null ? dayStart : Math.max(dayStart, preferredPart * 6 * 60);
    const windows = freeWindows(workspace, date, earliest)
      .flatMap(([from, to]): [number, number][] => from < preferredFrom && to > preferredFrom ? [[from, preferredFrom], [preferredFrom, to]] : [[from, to]])
      .sort((a, b) => Number(b[0] >= preferredFrom) - Number(a[0] >= preferredFrom) || a[0] - b[0]);
    const blocks: PlanBlock[] = [];
    const perDemand = new Map<string, number>();
    let budget = daily;
    for (const window of windows) {
      let cursor = window[0];
      while (budget >= block && cursor + block <= window[1]) {
        const demand = queue.find(item => item.left > 0 && item.due >= date && (item.overdue || (perDemand.get(item.key) ?? 0) < 2));
        if (!demand) break;
        blocks.push({ id: `${date}-${blocks.length}`, date, start: toTime(cursor), end: toTime(cursor + block), kind: demand.kind,
          title: demand.title, subjectId: demand.subjectId, entryId: demand.entryId, reason: demand.reason });
        demand.left -= block;
        perDemand.set(demand.key, (perDemand.get(demand.key) ?? 0) + 1);
        budget -= block;
        cursor += block + gap;
      }
    }
    blocks.sort((a, b) => a.start.localeCompare(b.start));
    return { date, label: offset === 0 ? 'Hoje' : offset === 1 ? 'Amanhã' : capitalize(atLocalNoon(date).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' })), blocks };
  });
  const unplanned = queue.filter(item => item.left > 0).map(item => ({ title: item.title, minutes: item.left, reason: item.reason }));
  const minutes = days.reduce((sum, day) => sum + day.blocks.length * block, 0);
  return { days, minutes, dailyMinutes: daily, unplanned };
}

export type Plan = NonNullable<ReturnType<typeof readPlan>>;
