'use client';

import Link from 'next/link';
import { ArrowUpRight, BookOpen, CalendarDays, CheckSquare, ClipboardList, ListTodo, Play, Plus, School, Timer } from 'lucide-react';
import { BlankSlate, WorkspaceHeading } from './presentation';
import { useFocus, useLocalDate, useWorkspace } from './store';
import { dueLabel, readDashboard, readNextClass, readStudyPlan } from './agenda';

const entryIcons = { task: CheckSquare, exam: ClipboardList, event: CalendarDays };

export function Dashboard() {
  const snapshot = useWorkspace();
  const { name, subjects, focusMinutes } = snapshot;
  const focus = useFocus();
  const today = useLocalDate();
  const { pendingTasks, upcomingExams, upcoming, week, dateLabel } = readDashboard(snapshot, today);
  const nextClass = today ? readNextClass(snapshot, new Date()) : null;
  const metrics = [
    { value: subjects.length, title: 'Disciplinas', icon: BookOpen, route: '/subjects', kind: 'subject' },
    { value: pendingTasks, title: 'Tarefas pendentes', icon: CheckSquare, route: '/tasks', kind: 'task' },
    { value: upcomingExams, title: 'Próximas provas', icon: ClipboardList, route: '/exams', kind: 'exam' },
  ];

  return <div className="ws-page">
    <WorkspaceHeading title={name ? `Olá, ${name}!` : 'Seu espaço de estudos'} description={dateLabel} action={<Link href={subjects.length ? '/tasks#novo' : '/subjects#novo'} className="orbit-button orbit-button--primary"><Plus size={17} aria-hidden="true" />{subjects.length ? 'Nova tarefa' : 'Nova disciplina'}</Link>} />
    <div className="home-metrics">{metrics.map(({ value, title, icon: Icon, route, kind }) => <Link key={route} href={route} className="ws-panel home-metric">
      <span className="entry-icon" data-kind={kind}><Icon size={19} aria-hidden="true" /></span>
      <span><strong>{value}</strong><span>{title}</span></span>
      <ArrowUpRight className="home-metric-arrow" size={16} aria-hidden="true" />
    </Link>)}</div>
    {nextClass && <Link href="/calendar" className="ws-panel home-next-class entry-row-link">
      <span className="entry-icon" data-kind="event"><School size={18} aria-hidden="true" /></span>
      <strong>{nextClass.now ? 'Aula agora' : 'Próxima aula'}: {nextClass.subjectName}</strong>
      <span>{[nextClass.now ? `até ${nextClass.end}` : `${nextClass.when}, ${nextClass.start}–${nextClass.end}`, nextClass.room].filter(Boolean).join(' · ')}</span>
    </Link>}
    <div className="home-layout">
      <section className="ws-panel home-agenda" aria-labelledby="home-agenda">
        <div className="ws-section-head"><div><h2 id="home-agenda">Próximos compromissos</h2></div><Link href="/calendar" className="ws-text-link">Ver calendário <ArrowUpRight size={15} aria-hidden="true" /></Link></div>
        {upcoming.length ? <ul className="entry-list">{upcoming.map(item => {
          const Icon = entryIcons[item.kind];
          return <li key={item.id}><Link className="entry-row entry-row-link" href={item.route}>
            <span className="entry-icon" data-kind={item.kind}><Icon size={17} aria-hidden="true" /></span>
            <span className="entry-copy"><strong>{item.title}</strong><small>{item.subjectName || item.kindName}</small></span>
            <time className="entry-date" dateTime={item.date}>{dueLabel(item, today)}</time>
          </Link></li>;
        })}</ul> : <BlankSlate icon={CalendarDays} title="Nenhum compromisso agendado" description="Provas, tarefas com prazo e eventos aparecem aqui." action={<Link href="/calendar" className="orbit-button orbit-button--secondary">Abrir calendário</Link>} />}
      </section>
      <section className="ws-panel home-focus" aria-labelledby="home-focus">
        <h2 id="home-focus"><Timer size={18} aria-hidden="true" /> Pomodoro</h2>
        <div className="home-focus-reading"><strong>{focus.state === 'idle' ? `${focusMinutes} min` : focus.status}</strong><p>{focus.mode === 'long' ? 'Pausa longa' : focus.mode === 'break' ? 'Pausa' : 'Sessão de foco'}</p></div>
        <Link className="orbit-button orbit-button--secondary" href="/pomodoro"><Play size={16} aria-hidden="true" /> Abrir cronômetro</Link>
      </section>
    </div>
    <section className="ws-panel week-panel" aria-labelledby="week-title">
      <div className="ws-section-head"><div><h2 id="week-title">Próximos 7 dias</h2><p>Compromissos por dia</p></div></div>
      <ol className="week-days">{week.map(day => <li key={day.key}>
        <time dateTime={day.key}><span>{day.weekday}</span><strong>{day.dayOfMonth}</strong></time>
        <span className="week-count" data-has-entries={day.count > 0}>{day.count}<span className="orbit-sr-only"> {day.count === 1 ? 'compromisso' : 'compromissos'}</span></span>
      </li>)}</ol>
    </section>
  </div>;
}

export function StudyPlan() {
  const snapshot = useWorkspace();
  const today = useLocalDate();
  const plan = readStudyPlan(snapshot, today);

  return <div className="ws-page">
    <WorkspaceHeading title="Plano de estudos" description="Prioridades organizadas pelos prazos das suas tarefas e provas." />
    <section className="ws-panel plan-panel" aria-label="Prioridades de estudo">
      {plan.length ? <ol className="plan-list">{plan.map((item, index) => {
        const Icon = entryIcons[item.kind];
        return <li key={item.id} className="plan-step">
          <span className="plan-step-number" aria-hidden="true">{index + 1}</span>
          <Link href={item.route}>
            <span className="entry-icon" data-kind={item.kind}><Icon size={19} aria-hidden="true" /></span>
            <span className="entry-copy"><strong>{item.title}</strong><small>{[item.kindName, item.subjectName].filter(Boolean).join(' · ')}</small></span>
            <span className="entry-date" data-overdue={item.overdue}>{dueLabel(item, today)}</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </li>;
      })}</ol> : <BlankSlate icon={ListTodo} title="Seu plano ainda não tem itens" description="Adicione uma tarefa pendente ou uma prova futura para ver suas prioridades." action={<Link href="/tasks" className="orbit-button orbit-button--secondary">Abrir tarefas</Link>} />}
    </section>
  </div>;
}
