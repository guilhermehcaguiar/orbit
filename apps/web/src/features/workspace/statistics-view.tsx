'use client';

import Link from 'next/link';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, CircleAlert, Flame, Lightbulb, Minus, Target, TrendingUp } from 'lucide-react';
import { WorkspaceHeading } from './presentation';
import { useLocalDate, useWorkspace } from './store';
import { dayParts, duration, periods, readStatistics, weekdays, type Insight, type Period, type Readiness, type Statistics } from './statistics';


/** Variação contra o período anterior: seta + texto, nunca só cor. */
function Delta({ value, period, upIsGood = true }: { value: number | null; period: string; upIsGood?: boolean }) {
  if (value === null) return <span className="stat-delta" data-tone="neutral"><Minus size={14} aria-hidden="true" />Sem dados nos {period} anteriores</span>;
  const tone = value === 0 ? 'neutral' : (value > 0) === upIsGood ? 'good' : 'bad';
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return <span className="stat-delta" data-tone={tone}><Icon size={14} aria-hidden="true" />{value > 0 ? '+' : ''}{value}% vs {period} anteriores</span>;
}

function StatTile({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return <div className="ws-panel stat-tile"><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong>{children}</div>;
}

const insightIcons = { positive: TrendingUp, attention: AlertTriangle, neutral: Lightbulb };
function Insights({ items }: { items: Insight[] }) {
  return <section className="ws-panel stats-insights" aria-labelledby="stats-insights">
    <div className="ws-section-head"><div><h2 id="stats-insights">Insights</h2><p>O que os seus números dizem agora</p></div></div>
    <ul>{items.map(item => {
      const Icon = insightIcons[item.tone];
      return <li key={item.title} data-tone={item.tone}><span className="insight-icon"><Icon size={18} aria-hidden="true" /></span><div><strong>{item.title}</strong><p>{item.detail}</p></div></li>;
    })}</ul>
  </section>;
}

function ticks(peak: number) {
  const step = [5, 10, 15, 30, 60, 120, 240, 600].find(candidate => peak / candidate <= 4) ?? 1200;
  const top = Math.max(step, Math.ceil(peak / step) * step);
  return { top, values: Array.from({ length: top / step + 1 }, (_, index) => index * step) };
}

/** Colunas de minutos de foco por dia ou semana, com dica no foco e na passagem do ponteiro. */
function FocusChart({ stats }: { stats: Statistics }) {
  const { series } = stats.focus;
  const [active, setActive] = useState<number | null>(null);
  const { top, values } = ticks(Math.max(...series.map(point => point.minutes)));
  const every = series.length > 14 ? 5 : 1;
  const point = active === null ? null : series[active];
  return <section className="ws-panel stats-focus-chart" aria-labelledby="stats-focus-chart">
    <div className="ws-section-head"><div><h2 id="stats-focus-chart">Minutos de foco por {series.length === 12 ? 'semana' : 'dia'}</h2><p>{stats.focus.activeDays} {stats.focus.activeDays === 1 ? 'dia ativo' : 'dias ativos'} no período</p></div></div>
    <div className="column-chart" onPointerLeave={() => setActive(null)}>
      <div className="column-axis" aria-hidden="true">{values.slice().reverse().map(value => <span key={value}>{value}</span>)}</div>
      <div className="column-plot" style={{ '--columns': series.length } as CSSProperties}>
        {values.map(value => <i key={value} className="column-grid" style={{ bottom: `${(value / top) * 100}%` }} aria-hidden="true" />)}
        {series.map((item, index) => <button key={item.start} type="button" className="column" aria-label={`${item.title}: ${item.minutes} minutos em ${item.sessions} ${item.sessions === 1 ? 'sessão' : 'sessões'}`}
          data-active={active === index} onPointerEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}>
          <span className="column-bar" style={{ height: `${(item.minutes / top) * 100}%` }} />
        </button>)}
        {point && active !== null && <div className="chart-tooltip" role="presentation" data-align={active < series.length * 0.2 ? 'start' : active >= series.length * 0.8 ? 'end' : 'center'} style={{ left: `${((active + (active >= series.length * 0.8 ? 1 : active < series.length * 0.2 ? 0 : 0.5)) / series.length) * 100}%` }}>
          <strong>{duration(point.minutes)}</strong><span>{point.title}</span><span>{point.sessions} {point.sessions === 1 ? 'sessão' : 'sessões'}</span>
        </div>}
      </div>
      <div className="column-labels" aria-hidden="true" style={{ '--columns': series.length } as CSSProperties}>{series.map((item, index) => <span key={item.start}>{index % every === 0 || index === series.length - 1 ? item.label : ''}</span>)}</div>
    </div>
    <details className="chart-table"><summary>Ver dados em tabela</summary>
      <table><thead><tr><th scope="col">Período</th><th scope="col">Minutos</th><th scope="col">Sessões</th></tr></thead>
        <tbody>{series.map(item => <tr key={item.start}><th scope="row">{item.title}</th><td>{item.minutes}</td><td>{item.sessions}</td></tr>)}</tbody></table>
    </details>
  </section>;
}

function Distribution({ stats }: { stats: Statistics }) {
  return <section className="ws-panel stats-distribution" aria-labelledby="stats-distribution">
    <div className="ws-section-head"><div><h2 id="stats-distribution">Foco por disciplina</h2><p>Distribuição do esforço no período</p></div></div>
    {stats.distribution.length ? <ul className="bar-list">{stats.distribution.map(row => <li key={row.name}>
      <span className="bar-name">{row.name}</span>
      <span className="bar-track" aria-hidden="true"><span style={{ width: `${Math.max(2, row.share)}%` }} /></span>
      <span className="bar-value">{duration(row.minutes)} <small>{row.share}%</small></span>
    </li>)}</ul> : <p className="stats-empty">Escolha uma disciplina ao iniciar o Pomodoro para ver aqui onde seu tempo vai.</p>}
  </section>;
}

function Rhythm({ stats }: { stats: Statistics }) {
  const { cells, peak } = stats.rhythm;
  const [active, setActive] = useState<string>('');
  return <section className="ws-panel stats-rhythm" aria-labelledby="stats-rhythm">
    <div className="ws-section-head"><div><h2 id="stats-rhythm">Ritmo da semana</h2><p>Minutos de foco por dia e horário de início</p></div></div>
    <div className="heatmap" role="table" aria-label="Minutos de foco por dia da semana e parte do dia" onPointerLeave={() => setActive('')}>
      <div role="row" className="heatmap-row"><span role="columnheader" />{weekdays.map(day => <span role="columnheader" key={day} className="heatmap-head">{day}</span>)}</div>
      {dayParts.map((part, partIndex) => <div role="row" className="heatmap-row" key={part.label}>
        <span role="rowheader" className="heatmap-part">{part.label}<small>{part.range}</small></span>
        {weekdays.map((day, dayIndex) => {
          const minutes = cells[dayIndex]![partIndex]!;
          const label = `${day}, ${part.label.toLowerCase()}: ${minutes} min`;
          return <span role="cell" key={day} tabIndex={0} className="heatmap-cell" aria-label={label} data-active={active === label}
            data-level={minutes ? Math.max(1, Math.ceil((minutes / peak) * 4)) : 0} onPointerEnter={() => setActive(label)} onFocus={() => setActive(label)} onBlur={() => setActive('')} />;
        })}
      </div>)}
    </div>
    <p className="heatmap-readout" aria-live="polite">{active || 'Passe o ponteiro ou navegue pelas células para ver os minutos.'}</p>
    <div className="heatmap-legend" aria-hidden="true"><span>Menos</span>{[0, 1, 2, 3, 4].map(level => <i key={level} data-level={level} />)}<span>Mais</span></div>
  </section>;
}

const readiness: Record<Readiness, { label: string; icon: typeof CheckCircle2 }> = {
  good: { label: 'Bem encaminhado', icon: CheckCircle2 },
  warning: { label: 'Precisa de atenção', icon: CircleAlert },
  critical: { label: 'Pouco preparo', icon: AlertTriangle },
};
function Exams({ stats }: { stats: Statistics }) {
  return <section className="ws-panel stats-exams" aria-labelledby="stats-exams">
    <div className="ws-section-head"><div><h2 id="stats-exams">Preparo para provas</h2><p>Próximos 30 dias, pelo foco das últimas duas semanas</p></div><Link href="/exams" className="ws-text-link">Provas <ArrowUpRight size={15} aria-hidden="true" /></Link></div>
    {stats.exams.length ? <ul className="readiness-list">{stats.exams.map(exam => {
      const { label, icon: Icon } = readiness[exam.readiness];
      return <li key={exam.id}>
        <div><strong>{exam.title}</strong><p>{[exam.subjectName || 'Sem disciplina', exam.daysUntil === 0 ? 'hoje' : `em ${exam.daysUntil} ${exam.daysUntil === 1 ? 'dia' : 'dias'}`].join(' · ')}</p></div>
        <span className="readiness-figures">{exam.focus14} min · {exam.pendingTasks} {exam.pendingTasks === 1 ? 'tarefa' : 'tarefas'}</span>
        <span className="readiness-status" data-status={exam.readiness}><Icon size={15} aria-hidden="true" />{label}</span>
      </li>;
    })}</ul> : <p className="stats-empty">Nenhuma prova nos próximos 30 dias.</p>}
  </section>;
}

const grade = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
function Grades({ stats }: { stats: Statistics }) {
  const { results, average } = stats.grades;
  if (!results.length) return null;
  return <section className="ws-panel stats-grades" aria-labelledby="stats-grades">
    <div className="ws-section-head"><div><h2 id="stats-grades">Notas</h2><p>Média geral {average === null ? '—' : grade(average)} em escala de 0 a 10</p></div><Link href="/exams" className="ws-text-link">Provas <ArrowUpRight size={15} aria-hidden="true" /></Link></div>
    <ul className="bar-list grade-list">{results.slice(0, 8).map(result => <li key={result.id}>
      <span className="bar-name"><strong>{result.title}</strong><small>{[result.subjectName, result.focusBefore === null ? '' : `${duration(result.focusBefore)} de foco antes`].filter(Boolean).join(' · ')}</small></span>
      <span className="bar-track" aria-hidden="true"><span style={{ width: `${Math.max(2, result.score * 10)}%` }} /></span>
      <span className="bar-value">{grade(result.grade)}/{grade(result.maxGrade)}</span>
    </li>)}</ul>
  </section>;
}

function Subjects({ stats }: { stats: Statistics }) {
  if (!stats.subjects.length) return null;
  return <section className="ws-panel stats-subjects" aria-labelledby="stats-subjects">
    <div className="ws-section-head"><div><h2 id="stats-subjects">Acompanhamento por disciplina</h2><p>Foco no período, tarefas e próxima prova</p></div></div>
    <div className="table-scroll"><table className="metrics-table">
      <thead><tr><th scope="col">Disciplina</th><th scope="col">Foco</th><th scope="col">Tarefas</th><th scope="col">Atrasadas</th><th scope="col">Média</th><th scope="col">Próxima prova</th></tr></thead>
      <tbody>{stats.subjects.map(row => <tr key={row.id}>
        <th scope="row">{row.name}</th>
        <td>{duration(row.focusMinutes)}</td>
        <td>{row.tasksTotal ? <span className="table-progress"><progress value={row.tasksDone} max={row.tasksTotal} aria-label={`Tarefas concluídas em ${row.name}`} />{row.tasksDone}/{row.tasksTotal}</span> : '—'}</td>
        <td>{row.overdue ? <span className="table-alert"><AlertTriangle size={14} aria-hidden="true" />{row.overdue}</span> : '0'}</td>
        <td>{row.average === null ? '—' : grade(row.average)}</td>
        <td>{row.nextExam ? `${row.nextExam.title} · ${row.nextExam.daysUntil === 0 ? 'hoje' : `${row.nextExam.daysUntil} d`}` : '—'}</td>
      </tr>)}</tbody>
    </table></div>
  </section>;
}

export function StatisticsPage() {
  const snapshot = useWorkspace();
  const today = useLocalDate();
  const [period, setPeriod] = useState<Period>(30);
  const stats = readStatistics(snapshot, today, period);
  const periodLabel = periods.find(item => item.value === period)?.label ?? '';

  return <div className="ws-page">
    <WorkspaceHeading title="Estatísticas" description="Seu ritmo de estudo, entregas e preparo para as provas." />
    <div className="stats-filters ws-segment" role="group" aria-label="Período">
      {periods.map(option => <button key={option.value} type="button" aria-pressed={period === option.value} onClick={() => setPeriod(option.value)}>{option.label}</button>)}
    </div>
    {!stats ? <section className="ws-panel stats-loading" aria-busy="true" /> : <div className="stats-dashboard">
      <div className="stat-tiles">
        <StatTile label="Tempo de foco" value={duration(stats.focus.minutes)}><Delta value={stats.focus.delta} period={periodLabel} /></StatTile>
        <StatTile label="Sessões concluídas" value={String(stats.focus.sessions)}><span className="stat-note">{stats.focus.sessions ? `Média de ${stats.focus.averageSession} min` : 'Nenhuma no período'}</span></StatTile>
        <StatTile label="Tarefas concluídas" value={String(stats.tasks.completed)}><Delta value={stats.tasks.previousCompleted ? Math.round(((stats.tasks.completed - stats.tasks.previousCompleted) / stats.tasks.previousCompleted) * 100) : null} period={periodLabel} /></StatTile>
        <StatTile label="Entregas no prazo" value={stats.tasks.onTimeRate === null ? '—' : `${stats.tasks.onTimeRate}%`}><span className="stat-note">{stats.tasks.overdue ? `${stats.tasks.overdue} ${stats.tasks.overdue === 1 ? 'atrasada' : 'atrasadas'} agora` : `${stats.tasks.pending} ${stats.tasks.pending === 1 ? 'pendente' : 'pendentes'}`}</span></StatTile>
      </div>
      <div className="stats-columns">
        <Insights items={stats.insights} />
        <section className="ws-panel stats-goal" aria-labelledby="stats-goal">
          <div className="ws-section-head"><div><h2 id="stats-goal">Meta da semana</h2><p>{duration(stats.goal.weekMinutes)} de {duration(stats.goal.weeklyMinutes)}</p></div><Link href="/settings" className="ws-text-link">Ajustar <ArrowUpRight size={15} aria-hidden="true" /></Link></div>
          <div className="goal-meter"><Target size={18} aria-hidden="true" /><progress value={stats.goal.percent} max={100} aria-label="Progresso da meta semanal" /><strong>{stats.goal.percent}%</strong></div>
          <div className="goal-streak"><Flame size={18} aria-hidden="true" /><div><strong>{stats.focus.streak.current} {stats.focus.streak.current === 1 ? 'dia' : 'dias'}</strong><span>sequência atual · recorde {stats.focus.streak.best}</span></div></div>
        </section>
      </div>
      <FocusChart stats={stats} />
      <div className="stats-columns">
        <Distribution stats={stats} />
        <Rhythm stats={stats} />
      </div>
      {stats.grades.results.length ? <div className="stats-columns"><Exams stats={stats} /><Grades stats={stats} /></div> : <Exams stats={stats} />}
      <Subjects stats={stats} />
    </div>}
  </div>;
}
