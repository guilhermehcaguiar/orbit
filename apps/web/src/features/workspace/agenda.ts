import { atLocalNoon, displayDate, localDate } from './local-day.ts';
import { byDate, type Entry, type EntryKind, type Subject, type Workspace } from './workspace.ts';

/**
 * Agenda das Entries: responde às perguntas que as telas fazem sobre um Workspace em um Dia local.
 * Enquanto o Dia local ainda não é conhecido (`today === ''`), nenhuma Entry é classificada por data.
 */

export const entryKinds: Record<EntryKind, { name: string; route: string }> = {
  task: { name: 'Tarefa', route: '/tasks' },
  exam: { name: 'Prova', route: '/exams' },
  event: { name: 'Evento', route: '/calendar' },
};

export interface AgendaEntry extends Entry {
  subjectName: string;
  kindName: string;
  route: string;
  /** Tarefa aberta com prazo anterior ao Dia local. Provas e eventos passados não ficam em atraso. */
  overdue: boolean;
}

export type TaskFilter = 'all' | 'pending' | 'done';
export type ExamFilter = 'all' | 'upcoming' | 'past';

const isOverdue = (item: Entry, today: string) => Boolean(today) && item.kind === 'task' && !item.done && item.date !== '' && item.date < today;
const isPast = (item: Entry, today: string) => Boolean(today) && item.date !== '' && item.date < today;
const isUpcoming = (item: Entry, today: string) => Boolean(today) && item.date >= today;

function decorator(subjects: Subject[], today: string) {
  const names = new Map(subjects.map(subject => [subject.id, subject.name]));
  return (item: Entry): AgendaEntry => ({ ...item,
    subjectName: names.get(item.subjectId) ?? '',
    kindName: entryKinds[item.kind].name,
    route: entryKinds[item.kind].route,
    overdue: isOverdue(item, today) });
}

/** Rótulo de data de uma Entry: "Hoje", "Em atraso", a data ou "Sem prazo". */
export function dueLabel(item: AgendaEntry, today: string) {
  if (!item.date) return 'Sem prazo';
  if (item.date === today) return 'Hoje';
  if (item.overdue) return 'Em atraso';
  return displayDate(item.date);
}

function localWeek(today: string, offset: number) {
  if (!today) return [];
  const noon = atLocalNoon(today);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(noon);
    date.setDate(noon.getDate() + offset + index);
    return {
      key: localDate(date),
      dayOfMonth: date.getDate(),
      weekday: date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
    };
  });
}

/** Tarefas vencidas ou com prazo hoje e provas de hoje. */
export function readReminders({ entries, subjects }: Workspace, today: string) {
  if (!today) return [];
  return entries.filter(item => item.date !== '' && item.date <= today
    && (item.kind === 'task' ? !item.done : item.kind === 'exam' && item.date === today))
    .sort(byDate).slice(0, 5).map(decorator(subjects, today));
}

export function readEntries({ entries, subjects }: Workspace, kind: 'task' | 'exam', filter: TaskFilter | ExamFilter, today: string) {
  const matches = (item: Entry) => {
    if (item.kind !== kind) return false;
    switch (filter) {
      case 'pending': return !item.done;
      case 'done': return item.done;
      case 'upcoming': return isUpcoming(item, today);
      case 'past': return isPast(item, today);
      default: return true;
    }
  };
  return entries.filter(matches).sort(byDate).map(decorator(subjects, today));
}

export function moveMonth(month: string, delta: number) {
  const date = atLocalNoon(`${month}-01`);
  date.setMonth(date.getMonth() + delta);
  return localDate(date).slice(0, 7);
}

/** Mês do calendário (`AAAA-MM`): grade de segunda a domingo e Entries do mês ou do dia escolhido. */
export function readCalendar({ entries, subjects }: Workspace, month: string, selection: string, today: string) {
  if (!month) return null;
  const first = atLocalNoon(`${month}-01`);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const inMonth = entries.filter(item => item.date.startsWith(month));
  const cells = Array.from({ length: Math.ceil((offset + daysInMonth) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1;
    if (day < 1 || day > daysInMonth) return null;
    const date = `${month}-${String(day).padStart(2, '0')}`;
    return { date, day, isToday: date === today,
      count: inMonth.filter(item => item.date === date).length,
      label: atLocalNoon(date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }) };
  });
  return {
    label: first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
    cells,
    entries: inMonth.filter(item => !selection || item.date === selection).sort(byDate).map(decorator(subjects, today)),
  };
}

/** Progresso de cada Subject: tarefas concluídas e provas vinculadas. */
export function readSubjects({ subjects, entries }: Workspace) {
  return subjects.map(subject => {
    const tasks = entries.filter(item => item.subjectId === subject.id && item.kind === 'task');
    return { ...subject,
      tasks: tasks.length,
      done: tasks.filter(item => item.done).length,
      exams: entries.filter(item => item.subjectId === subject.id && item.kind === 'exam').length };
  });
}

export function readSearchIndex({ subjects, entries }: Workspace) {
  return [
    ...subjects.map(item => ({ id: item.id, title: item.name, href: '/subjects', type: 'Disciplina' })),
    ...entries.map(item => ({ id: item.id, title: item.title, href: entryKinds[item.kind].route, type: entryKinds[item.kind].name })),
  ];
}

export function readDashboard({ entries, subjects }: Workspace, today: string) {
  const upcoming = entries.filter(item => isUpcoming(item, today) && !item.done).sort(byDate).slice(0, 5);
  return {
    pendingTasks: entries.filter(item => item.kind === 'task' && !item.done).length,
    upcomingExams: entries.filter(item => item.kind === 'exam' && isUpcoming(item, today)).length,
    upcoming: upcoming.map(decorator(subjects, today)),
    week: localWeek(today, 0).map(day => ({ ...day, count: entries.filter(item => item.date === day.key && !item.done).length })),
    dateLabel: today ? atLocalNoon(today).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', weekday: 'long' }) : '',
  };
}

export function readStudyPlan({ entries, subjects }: Workspace, today: string) {
  return entries.filter(item => (item.kind === 'exam' && isUpcoming(item, today)) || (item.kind === 'task' && !item.done))
    .sort(byDate).slice(0, 5).map(decorator(subjects, today));
}

export function readStatistics({ entries, sessions }: Workspace, today: string) {
  const tasks = entries.filter(item => item.kind === 'task');
  const completed = tasks.filter(item => item.done).length;
  const recent = localWeek(today, -6).map(({ key, weekday }) => {
    const daySessions = sessions.filter(session => localDate(new Date(session.endedAt)) === key);
    return {
      date: key, label: weekday,
      minutes: Math.floor(daySessions.reduce((sum, session) => sum + session.seconds, 0) / 60),
      count: daySessions.length,
    };
  });
  const minutes = recent.reduce((sum, day) => sum + day.minutes, 0);
  const count = recent.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(1, ...recent.map(day => day.minutes));
  return { totalTasks: tasks.length, completed, recent, minutes, count, peak };
}
