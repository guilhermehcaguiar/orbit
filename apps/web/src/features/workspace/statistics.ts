import { atLocalNoon, localDate } from './local-day.ts';
import type { StudySession } from './pomodoro.ts';
import type { Workspace } from './workspace.ts';

/**
 * Estatísticas do estudante: métricas de foco, tarefas e provas em um período, comparadas ao período anterior,
 * com séries para gráficos e insights em linguagem simples. Tudo é calculado a partir do Workspace e do Dia local.
 */

export const periods = [
  { value: 7, label: '7 dias' },
  { value: 30, label: '30 dias' },
  { value: 84, label: '12 semanas' },
] as const;
export type Period = (typeof periods)[number]['value'];

export const dayParts = [
  { label: 'Madrugada', range: '0h–6h', from: 0 },
  { label: 'Manhã', range: '6h–12h', from: 6 },
  { label: 'Tarde', range: '12h–18h', from: 12 },
  { label: 'Noite', range: '18h–24h', from: 18 },
] as const;
export const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;
const onWeekday = ['às segundas', 'às terças', 'às quartas', 'às quintas', 'às sextas', 'aos sábados', 'aos domingos'];
const inDayPart = ['de madrugada', 'pela manhã', 'à tarde', 'à noite'];

export type Readiness = 'good' | 'warning' | 'critical';
export interface Insight { tone: 'positive' | 'attention' | 'neutral'; title: string; detail: string }

/** Duração legível: "45 min", "2h", "16h 15min". */
export function duration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}min` : `${hours}h`;
}

export function addDays(date: string, days: number) {
  const next = atLocalNoon(date);
  next.setDate(next.getDate() + days);
  return localDate(next);
}
const daysBetween = (from: string, to: string) => Math.round((atLocalNoon(to).getTime() - atLocalNoon(from).getTime()) / 86_400_000);
const sessionDay = (session: StudySession) => localDate(new Date(session.endedAt));
const minutesOf = (sessions: StudySession[]) => Math.floor(sessions.reduce((sum, session) => sum + session.seconds, 0) / 60);
const inRange = (date: string, from: string, to: string) => date >= from && date <= to;
/** Variação percentual arredondada; nula quando não há base de comparação. */
const delta = (current: number, previous: number) => previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
const shortDate = (date: string) => atLocalNoon(date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** Dias seguidos com foco: a sequência atual termina hoje ou ontem. */
function streaks(days: Set<string>, today: string) {
  let current = 0;
  for (let day = days.has(today) ? today : addDays(today, -1); days.has(day); day = addDays(day, -1)) current++;
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  sorted.forEach((day, index) => {
    run = index > 0 && daysBetween(sorted[index - 1]!, day) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return { current, best };
}

function focusSeries(sessions: StudySession[], from: string, days: number) {
  const weekly = days > 31;
  const size = weekly ? 7 : 1;
  return Array.from({ length: days / size }, (_, index) => {
    const start = addDays(from, index * size);
    const end = addDays(start, size - 1);
    const slice = sessions.filter(session => inRange(sessionDay(session), start, end));
    return {
      start, end,
      label: weekly ? shortDate(start) : atLocalNoon(start).toLocaleDateString('pt-BR', days > 7 ? { day: '2-digit' } : { weekday: 'short' }).replace('.', ''),
      title: weekly ? `Semana de ${shortDate(start)} a ${shortDate(end)}` : atLocalNoon(start).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }),
      minutes: minutesOf(slice),
      sessions: slice.length,
    };
  });
}

/** Minutos de foco por dia da semana e parte do dia, pelo horário de início da sessão. */
function rhythm(sessions: StudySession[]) {
  const grid = weekdays.map(() => dayParts.map(() => 0));
  for (const session of sessions) {
    const start = new Date(session.endedAt - session.seconds * 1000);
    const weekday = (start.getDay() + 6) % 7;
    const part = Math.floor(start.getHours() / 6);
    grid[weekday]![part]! += session.seconds / 60;
  }
  const cells = grid.map(row => row.map(Math.floor));
  let best: { weekday: number; part: number; minutes: number } | null = null;
  cells.forEach((row, weekday) => row.forEach((minutes, part) => {
    if (minutes > 0 && (!best || minutes > best.minutes)) best = { weekday, part, minutes };
  }));
  return { cells, peak: Math.max(1, ...cells.flat()), best: best as { weekday: number; part: number; minutes: number } | null };
}

function measure(workspace: Workspace, today: string, days: Period) {
  const { sessions, entries, subjects, weeklyGoalMinutes } = workspace;
  const from = addDays(today, -(days - 1));
  const previousFrom = addDays(from, -days);
  const previousTo = addDays(from, -1);
  const current = sessions.filter(session => inRange(sessionDay(session), from, today));
  const previous = sessions.filter(session => inRange(sessionDay(session), previousFrom, previousTo));
  const minutes = minutesOf(current);
  const previousMinutes = minutesOf(previous);
  const activeDays = new Set(current.map(sessionDay)).size;

  const weekStart = addDays(today, -((atLocalNoon(today).getDay() + 6) % 7));
  const weekMinutes = minutesOf(sessions.filter(session => inRange(sessionDay(session), weekStart, today)));

  const tasks = entries.filter(item => item.kind === 'task');
  const completedIn = (start: string, end: string) => tasks.filter(item => item.done && item.completedAt !== null && inRange(localDate(new Date(item.completedAt)), start, end));
  const completed = completedIn(from, today);
  const withDeadline = completed.filter(item => item.date);
  const onTime = withDeadline.filter(item => localDate(new Date(item.completedAt!)) <= item.date).length;
  const overdue = tasks.filter(item => !item.done && item.date && item.date < today);
  const pending = tasks.filter(item => !item.done).length;

  const focusBySubject = new Map<string, number>();
  for (const session of current) focusBySubject.set(session.subjectId, (focusBySubject.get(session.subjectId) ?? 0) + session.seconds / 60);
  const recentFrom = addDays(today, -13);
  const recentFocus = (subjectId: string) => minutesOf(sessions.filter(session => session.subjectId === subjectId && inRange(sessionDay(session), recentFrom, today)));

  const exams = entries.filter(item => item.kind === 'exam' && item.date >= today && daysBetween(today, item.date) <= 30)
    .sort((a, b) => a.date.localeCompare(b.date)).map(item => {
      const subject = subjects.find(candidate => candidate.id === item.subjectId);
      const focus14 = item.subjectId ? recentFocus(item.subjectId) : 0;
      const pendingTasks = tasks.filter(task => !task.done && task.subjectId && task.subjectId === item.subjectId).length;
      const daysUntil = daysBetween(today, item.date);
      // Preparo: foco na disciplina nas últimas duas semanas, mais exigente conforme a prova se aproxima.
      const target = daysUntil <= 7 ? 120 : 60;
      const readiness: Readiness = focus14 >= target && pendingTasks === 0 ? 'good' : focus14 >= target / 2 ? 'warning' : 'critical';
      return { id: item.id, title: item.title, date: item.date, daysUntil, subjectName: subject?.name ?? '', focus14, pendingTasks, readiness };
    });

  // Notas: cada prova em escala de 0 a 10; a média da disciplina pondera pelos pesos quando eles existem.
  const graded = entries.filter(item => item.kind === 'exam' && item.grade !== null);
  const scale = (item: (typeof graded)[number]) => (item.grade! / item.maxGrade) * 10;
  const average = (list: typeof graded) => {
    if (!list.length) return null;
    const weighted = list.some(item => item.weight);
    const weights = list.map(item => weighted ? item.weight ?? 0 : 1);
    const total = weights.reduce((sum, weight) => sum + weight, 0) || list.length;
    return Math.round((list.reduce((sum, item, index) => sum + scale(item) * (weights[index] || (total === list.length ? 1 : 0)), 0) / total) * 10) / 10;
  };
  const results = graded.slice().sort((a, b) => b.date.localeCompare(a.date)).map(item => ({
    id: item.id, title: item.title, date: item.date, grade: item.grade!, maxGrade: item.maxGrade,
    score: Math.round(scale(item) * 10) / 10,
    subjectName: subjects.find(subject => subject.id === item.subjectId)?.name ?? '',
    focusBefore: item.subjectId ? minutesOf(sessions.filter(session => session.subjectId === item.subjectId && inRange(sessionDay(session), addDays(item.date, -13), item.date))) : null,
  }));

  const subjectRows = subjects.map(subject => {
    const own = tasks.filter(item => item.subjectId === subject.id);
    const nextExam = exams.find(exam => entries.find(item => item.id === exam.id)?.subjectId === subject.id) ?? null;
    return { id: subject.id, name: subject.name,
      focusMinutes: Math.floor(focusBySubject.get(subject.id) ?? 0),
      tasksDone: own.filter(item => item.done).length, tasksTotal: own.length,
      overdue: own.filter(item => !item.done && item.date && item.date < today).length,
      nextExam: nextExam && { title: nextExam.title, daysUntil: nextExam.daysUntil },
      average: average(graded.filter(item => item.subjectId === subject.id)) };
  });
  const unassigned = Math.floor(focusBySubject.get('') ?? 0);
  const distribution = [...subjectRows.filter(row => row.focusMinutes > 0).map(row => ({ name: row.name, minutes: row.focusMinutes })),
    ...(unassigned > 0 ? [{ name: 'Sem disciplina', minutes: unassigned }] : [])]
    .sort((a, b) => b.minutes - a.minutes).map(row => ({ ...row, share: minutes ? Math.round((row.minutes / minutes) * 100) : 0 }));

  const stats = {
    period: { days, from, to: today },
    focus: {
      minutes, previousMinutes, delta: delta(minutes, previousMinutes),
      sessions: current.length, previousSessions: previous.length,
      averageSession: current.length ? Math.round(minutes / current.length) : 0,
      activeDays, series: focusSeries(sessions, from, days), streak: streaks(new Set(sessions.map(sessionDay)), today),
    },
    goal: { weeklyMinutes: weeklyGoalMinutes, weekMinutes, percent: Math.min(100, Math.round((weekMinutes / weeklyGoalMinutes) * 100)),
      remainingDays: 7 - ((atLocalNoon(today).getDay() + 6) % 7) },
    rhythm: rhythm(current),
    tasks: {
      completed: completed.length, previousCompleted: completedIn(previousFrom, previousTo).length,
      onTimeRate: withDeadline.length ? Math.round((onTime / withDeadline.length) * 100) : null,
      completionRate: tasks.length ? Math.round((tasks.filter(item => item.done).length / tasks.length) * 100) : null,
      overdue: overdue.length, pending,
    },
    exams,
    grades: { average: average(graded.map(item => ({ ...item, weight: null }))), results },
    subjects: subjectRows,
    distribution,
  };
  return { ...stats, overdueSubjects: overdue.map(item => subjects.find(subject => subject.id === item.subjectId)?.name ?? '') };
}

type Measures = ReturnType<typeof measure>;
export type Statistics = Omit<Measures, 'overdueSubjects'> & { insights: Insight[] };

export function readStatistics(workspace: Workspace, today: string, days: Period = 30): Statistics | null {
  if (!today) return null;
  const { overdueSubjects, ...stats } = measure(workspace, today, days);
  return { ...stats, insights: insights(stats, overdueSubjects) };
}

/** Até cinco observações, das mais urgentes às de acompanhamento. */
function insights(stats: Omit<Measures, 'overdueSubjects'>, overdueSubjects: string[]): Insight[] {
  const list: Insight[] = [];
  const { focus, goal, tasks, exams, rhythm: grid, subjects, period } = stats;
  const urgent = exams.find(exam => exam.readiness === 'critical' && exam.daysUntil <= 14);
  if (urgent) {
    list.push({ tone: 'attention', title: `${urgent.title} ${urgent.daysUntil === 0 ? 'é hoje' : `em ${urgent.daysUntil} ${urgent.daysUntil === 1 ? 'dia' : 'dias'}`}`,
      detail: urgent.subjectName
        ? `Só ${urgent.focus14} min de foco em ${urgent.subjectName} nas últimas duas semanas${urgent.pendingTasks ? ` e ${urgent.pendingTasks} ${urgent.pendingTasks === 1 ? 'tarefa pendente' : 'tarefas pendentes'}` : ''}.`
        : 'Vincule a prova a uma disciplina e registre sessões de foco nela para acompanhar o preparo.' });
  }
  if (tasks.overdue) {
    const counts = new Map<string, number>();
    overdueSubjects.filter(Boolean).forEach(name => counts.set(name, (counts.get(name) ?? 0) + 1));
    const top = [...counts].sort((a, b) => b[1] - a[1])[0];
    list.push({ tone: 'attention', title: `${tasks.overdue} ${tasks.overdue === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}`,
      detail: top ? `A maior parte está em ${top[0]}. Resolver as atrasadas primeiro libera o plano da semana.` : 'Reveja os prazos ou conclua as tarefas para manter o plano em dia.' });
  }
  if (focus.minutes === 0) {
    list.push({ tone: 'neutral', title: 'Nenhuma sessão de foco no período', detail: 'Conclua um Pomodoro vinculado a uma disciplina para começar a medir seu ritmo.' });
  } else if (focus.delta !== null && Math.abs(focus.delta) >= 20) {
    list.push(focus.delta > 0
      ? { tone: 'positive', title: `${focus.delta}% mais foco que nos ${period.days} dias anteriores`, detail: `${duration(focus.minutes)} agora, contra ${duration(focus.previousMinutes)} antes.` }
      : { tone: 'attention', title: `${Math.abs(focus.delta)}% menos foco que nos ${period.days} dias anteriores`, detail: `${duration(focus.minutes)} agora, contra ${duration(focus.previousMinutes)} antes.` });
  }
  if (focus.streak.current >= 3) {
    list.push({ tone: 'positive', title: `Sequência de ${focus.streak.current} dias estudando`,
      detail: focus.streak.current >= focus.streak.best ? 'É o seu recorde. Uma sessão hoje mantém a sequência.' : `Seu recorde é de ${focus.streak.best} dias.` });
  }
  if (focus.minutes > 0 && goal.percent < 100 && goal.remainingDays > 0) {
    const missing = goal.weeklyMinutes - goal.weekMinutes;
    list.push({ tone: 'neutral', title: `${goal.percent}% da meta semanal`,
      detail: `Faltam ${duration(missing)}. Cerca de ${duration(Math.ceil(missing / goal.remainingDays))} por dia até domingo.` });
  } else if (goal.percent >= 100) {
    list.push({ tone: 'positive', title: 'Meta semanal cumprida', detail: `${duration(goal.weekMinutes)} de foco nesta semana.` });
  }
  const neglected = subjects.find(subject => subject.focusMinutes === 0 && (subject.tasksTotal - subject.tasksDone > 0 || subject.nextExam));
  if (neglected && focus.minutes > 0) {
    list.push({ tone: 'attention', title: `${neglected.name} sem foco no período`, detail: 'Há tarefas ou provas pendentes nessa disciplina e nenhuma sessão registrada.' });
  }
  if (grid.best && focus.sessions >= 3) {
    const part = dayParts[grid.best.part]!;
    list.push({ tone: 'neutral', title: `Você rende mais ${onWeekday[grid.best.weekday]} ${inDayPart[grid.best.part]}`, detail: `${grid.best.minutes} min de foco nesse horário (${part.range}) no período.` });
  }
  const low = subjects.filter(subject => subject.average !== null && subject.average < 6).sort((a, b) => a.average! - b.average!)[0];
  if (low) list.push({ tone: 'attention', title: `Média ${low.average!.toLocaleString('pt-BR')} em ${low.name}`, detail: 'Abaixo de 6. Reserve sessões de foco nessa disciplina antes da próxima prova.' });
  const linked = stats.grades.results.filter(result => result.focusBefore !== null);
  const prepared = linked.filter(result => result.focusBefore! >= 120);
  const rushed = linked.filter(result => result.focusBefore! < 120);
  if (prepared.length && rushed.length && linked.length >= 3) {
    const mean = (list: typeof linked) => Math.round((list.reduce((sum, item) => sum + item.score, 0) / list.length) * 10) / 10;
    const [high, lowScore] = [mean(prepared), mean(rushed)];
    if (high - lowScore >= 1) list.push({ tone: 'positive', title: `Com 2h ou mais de foco antes, sua nota média é ${high.toLocaleString('pt-BR')}`,
      detail: `Nas provas com menos preparo, a média foi ${lowScore.toLocaleString('pt-BR')}.` });
  }
  if (tasks.onTimeRate !== null && tasks.completed >= 3) {
    list.push(tasks.onTimeRate >= 80
      ? { tone: 'positive', title: `${tasks.onTimeRate}% das tarefas entregues no prazo`, detail: `${tasks.completed} concluídas no período.` }
      : { tone: 'attention', title: `Só ${tasks.onTimeRate}% das tarefas no prazo`, detail: 'Comece as tarefas com prazo mais cedo ou divida as maiores.' });
  }
  return list.slice(0, 5);
}
