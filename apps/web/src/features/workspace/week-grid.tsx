'use client';

import { type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, IconButton } from '@orbit/design-system';
import { moveWeek, weekStart, type readWeek, type TimedItem } from './agenda';

const firstHour = 7;
const lastHour = 23;
const minutes = (time: string) => { const [hours, mins] = time.split(':').map(Number) as [number, number]; return hours * 60 + mins; };
const span = (lastHour - firstHour) * 60;
const position = (item: TimedItem): CSSProperties => {
  const start = Math.max(minutes(item.start), firstHour * 60);
  const end = Math.min(Math.max(minutes(item.end), start + 30), lastHour * 60);
  return { '--top': `${((start - firstHour * 60) / span) * 100}%`, '--height': `${((end - start) / span) * 100}%` } as CSSProperties;
};
const kindLabel = { class: 'Aula', exam: 'Prova', event: 'Evento' };

/** Semana de segunda a domingo com aulas, provas e eventos na grade de horários e os demais compromissos no topo de cada dia. */
export function WeekGrid({ week, start, today, onWeek, onOpen }: {
  week: ReturnType<typeof readWeek>;
  start: string;
  today: string;
  onWeek: (start: string) => void;
  onOpen: (item: { id: string; kind: TimedItem['kind'] | 'task' }) => void;
}) {
  return <section className="ws-panel week-grid" aria-label="Calendário semanal">
    <header className="month-head">
      <h2 aria-live="polite">{week.label}</h2>
      <div className="month-controls">
        <IconButton label="Semana anterior" onClick={() => onWeek(moveWeek(start, -1))}><ChevronLeft size={18} aria-hidden="true" /></IconButton>
        <Button variant="secondary" size="sm" disabled={!today} onClick={() => onWeek(weekStart(today))}>Hoje</Button>
        <IconButton label="Próxima semana" onClick={() => onWeek(moveWeek(start, 1))}><ChevronRight size={18} aria-hidden="true" /></IconButton>
      </div>
    </header>
    <div className="week-scroll">
      <div className="week-board">
        <div className="week-hours" aria-hidden="true">{Array.from({ length: lastHour - firstHour }, (_, index) => <span key={index}>{String(firstHour + index).padStart(2, '0')}h</span>)}</div>
        {week.days.map(day => <div className="week-day" key={day.date} aria-label={`${day.name}, ${day.label}`} role="group">
          <div className="week-day-head" data-today={day.isToday}><strong>{day.name.slice(0, 3)}</strong><span>{day.label}</span></div>
          <ul className="week-all-day">{day.allDay.map(item => <li key={item.id}>
            <button type="button" data-kind={item.kind} onClick={() => onOpen({ id: item.id, kind: item.kind })}>{item.title}</button>
          </li>)}</ul>
          <div className="week-slots">
            {day.timed.map(item => <button key={`${item.kind}-${item.id}`} type="button" className="week-block" data-kind={item.kind} style={position(item)}
              aria-label={`${kindLabel[item.kind]}: ${item.title}, ${item.start} às ${item.end}${item.detail ? `, ${item.detail}` : ''}`} onClick={() => onOpen(item)}>
              <strong>{item.title}</strong><span>{item.start}–{item.end}{item.detail ? ` · ${item.detail}` : ''}</span>
            </button>)}
          </div>
        </div>)}
      </div>
    </div>
  </section>;
}
