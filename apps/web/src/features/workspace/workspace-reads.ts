import { localDate } from './local-day.ts';
import { byDate, type Workspace } from './workspace.ts';

function localWeek(today: string, offset: number) {
  if (!today) return [];
  const noon = new Date(`${today}T12:00:00`);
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

export function readDashboard({ entries }: Workspace, today: string) {
  const tasks = entries.filter(item => item.kind === 'task' && !item.done);
  const exams = entries.filter(item => item.kind === 'exam' && item.date >= today);
  const upcoming = entries.filter(item => item.date && item.date >= today && !item.done).sort(byDate).slice(0, 5);
  const week = localWeek(today, 0).map(day => ({
    ...day,
    count: entries.filter(item => item.date === day.key && !item.done).length,
  }));
  return { pendingTasks: tasks.length, upcomingExams: exams.length, upcoming, week };
}

export function readStudyPlan({ entries }: Workspace, today: string) {
  return entries.filter(item => (item.kind === 'exam' && item.date >= today) || (item.kind === 'task' && !item.done)).sort(byDate).slice(0, 5);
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
