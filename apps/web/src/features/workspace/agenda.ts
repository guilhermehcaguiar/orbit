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
  /** Minutos de foco registrados nesta tarefa ou prova. */
  focusMinutes: number;
}

export type TaskFilter = 'all' | 'pending' | 'done';
export type ExamFilter = 'all' | 'upcoming' | 'past';

const isOverdue = (item: Entry, today: string) => Boolean(today) && item.kind === 'task' && !item.done && item.date !== '' && item.date < today;
const isPast = (item: Entry, today: string) => Boolean(today) && item.date !== '' && item.date < today;
const isUpcoming = (item: Entry, today: string) => Boolean(today) && item.date >= today;

function decorator(subjects: Subject[], today: string, sessions: { entryId: string; seconds: number }[] = []) {
  const names = new Map(subjects.map(subject => [subject.id, subject.name]));
  const focus = new Map<string, number>();
  for (const session of sessions) if (session.entryId) focus.set(session.entryId, (focus.get(session.entryId) ?? 0) + session.seconds);
  return (item: Entry): AgendaEntry => ({ ...item,
    focusMinutes: Math.floor((focus.get(item.id) ?? 0) / 60),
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

export function readEntries({ entries, subjects, sessions }: Workspace, kind: 'task' | 'exam', filter: TaskFilter | ExamFilter, today: string) {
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
  return entries.filter(matches).sort(byDate).map(decorator(subjects, today, sessions));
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

export const weekdayNames = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'] as const;

/** Segunda-feira da semana que contém `date`. */
export function weekStart(date: string) {
  const noon = atLocalNoon(date);
  noon.setDate(noon.getDate() - ((noon.getDay() + 6) % 7));
  return localDate(noon);
}
function shift(date: string, days: number) {
  const noon = atLocalNoon(date);
  noon.setDate(noon.getDate() + days);
  return localDate(noon);
}
export const moveWeek = (start: string, delta: number) => shift(start, delta * 7);

export interface TimedItem { id: string; kind: 'class' | 'exam' | 'event'; title: string; detail: string; start: string; end: string }

/** Semana de segunda a domingo: aulas recorrentes e provas ou eventos com horário na grade; o resto como compromissos do dia. */
export function readWeek({ entries, subjects, classes }: Workspace, start: string, today: string) {
  const names = new Map(subjects.map(subject => [subject.id, subject.name]));
  const decorate = decorator(subjects, today);
  const days = weekdayNames.map((name, weekday) => {
    const date = shift(start, weekday);
    const items = entries.filter(item => item.date === date);
    const timed: TimedItem[] = [
      ...classes.filter(slot => slot.weekday === weekday).map(slot => ({ id: slot.id, kind: 'class' as const,
        title: names.get(slot.subjectId) ?? 'Aula', detail: slot.room, start: slot.start, end: slot.end })),
      ...items.filter(item => item.kind !== 'task' && item.time).map(item => ({ id: item.id, kind: item.kind as 'exam' | 'event',
        title: item.title, detail: names.get(item.subjectId) ?? '', start: item.time, end: endAfter(item.time, item.kind === 'exam' ? 120 : 60) })),
    ].sort((a, b) => a.start.localeCompare(b.start));
    return { date, name, label: atLocalNoon(date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), isToday: date === today,
      timed, allDay: items.filter(item => item.kind === 'task' || !item.time).sort(byDate).map(decorate) };
  });
  const end = shift(start, 6);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const format = (date: string, options: Intl.DateTimeFormatOptions) => atLocalNoon(date).toLocaleDateString('pt-BR', options);
  return { days, label: sameMonth ? `${format(start, { day: 'numeric' })} a ${format(end, { day: 'numeric', month: 'long', year: 'numeric' })}`
    : `${format(start, { day: 'numeric', month: 'short' })} a ${format(end, { day: 'numeric', month: 'short', year: 'numeric' })}` };
}

function endAfter(time: string, minutes: number) {
  const [hours, mins] = time.split(':').map(Number) as [number, number];
  const total = Math.min(23 * 60 + 59, hours * 60 + mins + minutes);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Próxima aula a partir de agora: hoje ainda por começar ou em andamento, senão nos próximos dias. */
export function readNextClass({ classes, subjects }: Workspace, now: Date) {
  if (!classes.length) return null;
  const weekday = (now.getDay() + 6) % 7;
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  for (let offset = 0; offset < 8; offset++) {
    const day = (weekday + offset) % 7;
    const slot = classes.filter(item => item.weekday === day && (offset > 0 || item.end > time)).sort((a, b) => a.start.localeCompare(b.start))[0];
    if (slot) {
      return { ...slot, subjectName: subjects.find(subject => subject.id === slot.subjectId)?.name ?? 'Aula',
        when: offset === 0 ? (slot.start <= time ? 'Agora' : 'Hoje') : offset === 1 ? 'Amanhã' : weekdayNames[day]!, now: offset === 0 && slot.start <= time };
    }
  }
  return null;
}
