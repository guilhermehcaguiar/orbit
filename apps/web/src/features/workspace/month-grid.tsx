'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, IconButton } from '@orbit/design-system';
import { moveMonth, type readCalendar } from './agenda';

export function MonthGrid({ calendar, month, today, selection, onMonth, onDate }: {
  calendar: ReturnType<typeof readCalendar>;
  month: string;
  today: string;
  selection: string;
  onMonth: (month: string) => void;
  onDate: (date: string) => void;
}) {
  if (!calendar) return <section className="ws-panel month-grid" aria-label="Calendário mensal" aria-busy="true" />;

  return <section className="ws-panel month-grid" aria-label="Calendário mensal">
    <header className="month-head">
      <h2 aria-live="polite">{calendar.label}</h2>
      <div className="month-controls">
        <IconButton label="Mês anterior" onClick={() => onMonth(moveMonth(month, -1))}><ChevronLeft size={18} aria-hidden="true" /></IconButton>
        <Button variant="secondary" size="sm" disabled={!today} onClick={() => { onMonth(today.slice(0, 7)); onDate(today); }}>Hoje</Button>
        <IconButton label="Próximo mês" onClick={() => onMonth(moveMonth(month, 1))}><ChevronRight size={18} aria-hidden="true" /></IconButton>
      </div>
    </header>
    <div className="month-days">
      {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(day => <span className="month-weekday" key={day}>{day}</span>)}
      {calendar.cells.map((cell, index) => cell === null ? <span className="month-outside" key={index} aria-hidden="true" /> :
        <button className="month-day" key={cell.date} type="button" aria-current={cell.isToday ? 'date' : undefined} aria-pressed={cell.date === selection} aria-label={`${cell.label}, ${cell.count} ${cell.count === 1 ? 'compromisso' : 'compromissos'}`} onClick={() => onDate(cell.date)}>
          <span>{cell.day}</span>
          {cell.count > 0 && <span className="month-mark" aria-hidden="true">{cell.count}</span>}
        </button>)}
    </div>
  </section>;
}
