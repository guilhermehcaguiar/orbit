'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, BookOpen, CalendarDays, Check, ClipboardList, ListTodo, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, IconButton, Input } from '@orbit/design-system';
import { MonthGrid } from './month-grid';
import { BlankSlate, EditorDialog, WorkspaceHeading } from './presentation';
import { displayDate, limits, useLocalDate, workspace, useWorkspace, type Entry, type EntryKind, type Subject } from './store';
import { readCalendar, readEntries, readSubjects, type ExamFilter, type TaskFilter } from './agenda';

function useNewRecordShortcut(open: (value: 'new') => void) {
  useEffect(() => {
    let frame: number | undefined;
    const followLink = () => {
      if (window.location.hash !== '#novo') return;
      window.cancelAnimationFrame(frame ?? 0);
      frame = window.requestAnimationFrame(() => {
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
        open('new');
      });
    };
    followLink();
    window.addEventListener('hashchange', followLink);
    return () => {
      window.cancelAnimationFrame(frame ?? 0);
      window.removeEventListener('hashchange', followLink);
    };
  }, [open]);
}

function RemoveDialog({ name, description, onRemove, onClose }: {
  name: string;
  description?: string;
  onRemove: () => void;
  onClose: () => void;
}) {
  return <EditorDialog title={`Remover ${name}?`} onClose={onClose}>
    {description && <p className="ws-dialog-copy">{description}</p>}
    <div className="ws-form-actions">
      <Button variant="secondary" onClick={onClose}>Cancelar</Button>
      <Button className="ws-danger" onClick={onRemove}>Confirmar remoção</Button>
    </div>
  </EditorDialog>;
}

export function Subjects() {
  const snapshot = useWorkspace();
  const subjects = readSubjects(snapshot);
  const [editor, setEditor] = useState<Subject | 'new' | null>(null);
  useNewRecordShortcut(setEditor);
  const [removing, setRemoving] = useState<Subject | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const editing = editor && editor !== 'new' ? editor : null;

  function openEditor(value: Subject | 'new') {
    setError('');
    setEditor(value);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      workspace.saveSubject({ id: editing?.id, name: String(data.get('name')), teacher: String(data.get('teacher')) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar a disciplina.');
      return;
    }
    setNotice(editing ? 'Disciplina atualizada.' : 'Disciplina adicionada.');
    setEditor(null);
  }

  function remove(id: string) {
    workspace.removeSubject(id);
    setNotice('Disciplina removida.');
    setRemoving(null);
  }

  return <div className="ws-page">
    <WorkspaceHeading title="Disciplinas" description="Acompanhe as tarefas e provas vinculadas a cada matéria." action={<Button onClick={() => openEditor('new')} icon={<Plus size={17} aria-hidden="true" />}>Nova disciplina</Button>} />
    <span className="orbit-sr-only" role="status">{notice}</span>
    {subjects.length === 0 ? <div className="ws-panel"><BlankSlate icon={BookOpen} title="Nenhuma disciplina cadastrada" description="Adicione sua primeira disciplina para organizar tarefas e provas." action={<Button variant="secondary" onClick={() => openEditor('new')}>Adicionar disciplina</Button>} /></div> :
      <ul className="subject-grid">{subjects.map((subject, index) => {
        const { tasks, done, exams } = subject;
        return <li className="ws-panel subject-tile" data-color={index % 3} key={subject.id}>
          <div className="subject-tile-top">
            <span className="subject-monogram" aria-hidden="true">{subject.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span>
            <div className="ws-icon-actions">
              <IconButton label={`Editar ${subject.name}`} onClick={() => openEditor(subject)}><Pencil size={17} aria-hidden="true" /></IconButton>
              <IconButton label={`Remover ${subject.name}`} onClick={() => setRemoving(subject)}><Trash2 size={17} aria-hidden="true" /></IconButton>
            </div>
          </div>
          <h2>{subject.name}</h2>{subject.teacher && <p>{subject.teacher}</p>}
          <div className="subject-tile-progress">
            <span>{tasks ? `${done} de ${tasks} tarefas concluídas` : 'Sem tarefas vinculadas'}</span>
            {tasks > 0 && <progress value={done} max={tasks} aria-label={`Tarefas concluídas em ${subject.name}`} />}
          </div>
          <span className="subject-tile-exams"><ClipboardList size={16} aria-hidden="true" />{exams} {exams === 1 ? 'prova' : 'provas'}</span>
        </li>;
      })}</ul>}
    {editor && <EditorDialog title={editing ? 'Editar disciplina' : 'Nova disciplina'} onClose={() => setEditor(null)} focusField>
      <form className="ws-form" onSubmit={save}>
        <Input label="Nome da disciplina" name="name" defaultValue={editing?.name} maxLength={limits.subjectName} required error={error || undefined} onChange={() => setError('')} />
        <Input label="Professor(a)" name="teacher" defaultValue={editing?.teacher} maxLength={limits.teacher} />
        <span className="orbit-sr-only" role="alert">{error}</span>
        <div className="ws-form-actions"><Button variant="secondary" onClick={() => setEditor(null)}>Cancelar</Button><Button type="submit">{editing ? 'Salvar disciplina' : 'Adicionar disciplina'}</Button></div>
      </form>
    </EditorDialog>}
    {removing && <RemoveDialog name={removing.name} description="Tarefas, provas e eventos vinculados serão mantidos sem disciplina." onClose={() => setRemoving(null)} onRemove={() => remove(removing.id)} />}
  </div>;
}

const formatGrade = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

const labels = {
  task: { title: 'Tarefas', create: 'Nova tarefa', singular: 'tarefa', date: 'Prazo', icon: ListTodo },
  exam: { title: 'Provas', create: 'Nova prova', singular: 'prova', date: 'Data da prova', icon: ClipboardList },
  event: { title: 'Calendário', create: 'Novo evento', singular: 'evento', date: 'Data do evento', icon: CalendarDays },
};
const taskFilters: { value: TaskFilter; label: string }[] = [{ value: 'all', label: 'Todas' }, { value: 'pending', label: 'Pendentes' }, { value: 'done', label: 'Concluídas' }];
const examFilters: { value: ExamFilter; label: string }[] = [{ value: 'all', label: 'Todas' }, { value: 'upcoming', label: 'Próximas' }, { value: 'past', label: 'Anteriores' }];
type Filter = TaskFilter | ExamFilter;

export function Organizer({ kind }: { kind: EntryKind }) {
  const snapshot = useWorkspace();
  const { subjects } = snapshot;
  const [editor, setEditor] = useState<Entry | 'new' | null>(null);
  useNewRecordShortcut(setEditor);
  const [removing, setRemoving] = useState<Entry | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedMonth, setMonth] = useState('');
  const [selectedDate, setDate] = useState('');
  const today = useLocalDate();
  const month = selectedMonth || today.slice(0, 7);
  const editing = editor && editor !== 'new' ? editor : null;
  const words = labels[kind];
  const isCalendar = kind === 'event';
  const filters = kind === 'task' ? taskFilters : examFilters;
  const calendar = isCalendar ? readCalendar(snapshot, month, selectedDate, today) : null;
  const items = isCalendar ? calendar?.entries ?? [] : readEntries(snapshot, kind, filter, today);

  function openEditor(value: Entry | 'new') {
    setError('');
    setEditor(value);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    let entry: Entry;
    try {
      const number = (name: string) => { const value = String(data.get(name) ?? '').trim().replace(',', '.'); return value === '' ? null : Number(value); };
      entry = workspace.saveEntry({ id: editing?.id, kind, title: String(data.get('title')),
        date: String(data.get('date')), subjectId: String(data.get('subjectId')), time: String(data.get('time') ?? ''),
        weight: number('weight'), grade: number('grade'), maxGrade: number('maxGrade') ?? 10, topics: String(data.get('topics') ?? '') });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o registro.');
      return;
    }
    if (isCalendar) {
      setMonth(entry.date.slice(0, 7));
      setDate(entry.date);
    } else {
      setFilter('all');
    }
    setNotice(editing ? 'Registro atualizado.' : 'Registro adicionado.');
    setEditor(null);
  }

  function remove(id: string) {
    workspace.removeEntry(id);
    setNotice('Registro removido.');
    setRemoving(null);
  }

  function toggle(item: Entry) {
    workspace.toggleTask(item.id);
    setNotice(item.done ? 'Tarefa reaberta.' : 'Tarefa concluída.');
  }

  const list = <section className="ws-panel entry-panel" aria-labelledby="entry-list-title">
    <div className="ws-section-head">
      <div><h2 id="entry-list-title">{isCalendar ? selectedDate ? displayDate(selectedDate) : 'Compromissos do mês' : kind === 'task' ? 'Suas tarefas' : 'Suas provas'}</h2>
        {items.length > 0 && <p>{items.length} {items.length === 1 ? 'registro' : 'registros'}</p>}</div>
      {isCalendar && selectedDate && <Button size="sm" variant="ghost" onClick={() => setDate('')}>Ver mês inteiro</Button>}
      {!isCalendar && <div className="ws-segment" aria-label={`Filtrar ${words.title.toLowerCase()}`} role="group">
        {filters.map(option => <button key={option.value} type="button" aria-pressed={filter === option.value} onClick={() => setFilter(option.value)}>{option.label}</button>)}
      </div>}
    </div>
    {items.length === 0 ? <BlankSlate icon={words.icon} title={isCalendar ? 'Sem compromissos neste período' : kind === 'task' ? 'Nenhuma tarefa nesta lista' : 'Nenhuma prova nesta lista'} action={filter === 'all' && <Button variant="secondary" onClick={() => openEditor('new')}>{words.create}</Button>} /> :
      <ul className="entry-list">{items.map(item => {
        const Icon = labels[item.kind].icon;
        const due = item.overdue;
        return <li key={item.id} className={item.done ? 'entry-row entry-done' : 'entry-row'}>
          {kind === 'task' ? <button className="task-toggle" aria-pressed={item.done} aria-label={`${item.done ? 'Reabrir' : 'Concluir'} ${item.title}`} onClick={() => toggle(item)} type="button">{item.done && <Check size={16} aria-hidden="true" />}</button> :
            <span className="entry-icon" data-kind={item.kind}><Icon size={19} aria-hidden="true" /></span>}
          <div className="entry-copy"><strong>{item.title}</strong><p>{[isCalendar ? labels[item.kind].singular : '', item.subjectName, item.kind === 'exam' && item.weight !== null ? `peso ${item.weight}%` : '', item.focusMinutes ? `${item.focusMinutes} min de foco` : ''].filter(Boolean).join(' · ') || 'Sem disciplina'}</p>
            {item.kind === 'exam' && item.topics && kind === 'exam' && <p className="entry-topics">{item.topics}</p>}</div>
          <div className="entry-date" data-overdue={Boolean(due)}><span>{displayDate(item.date)}{item.time && ` · ${item.time}`}</span>{due ? <small>Em atraso</small> : item.done ? <small>Concluída</small> : item.kind === 'exam' && item.grade !== null ? <small className="entry-grade">Nota {formatGrade(item.grade)}/{formatGrade(item.maxGrade)}</small> : null}</div>
          <div className="ws-icon-actions">
            {kind === item.kind ? <>
              <IconButton label={`Editar ${item.title}`} onClick={() => openEditor(item)}><Pencil size={16} aria-hidden="true" /></IconButton>
              <IconButton label={`Remover ${item.title}`} onClick={() => setRemoving(item)}><Trash2 size={16} aria-hidden="true" /></IconButton>
            </> : <Link className="entry-link" href={item.route} aria-label={`Abrir ${item.title} em ${labels[item.kind].title.toLowerCase()}`}><ArrowUpRight size={17} aria-hidden="true" /></Link>}
          </div>
        </li>;
      })}</ul>}
  </section>;

  return <div className="ws-page">
    <WorkspaceHeading title={words.title} description={isCalendar ? 'Tarefas, provas e eventos no mesmo calendário.' : kind === 'task' ? 'Organize o que precisa fazer e acompanhe os prazos.' : 'Acompanhe as avaliações por data e disciplina.'} action={<Button onClick={() => openEditor('new')} icon={<Plus size={17} aria-hidden="true" />}>{words.create}</Button>} />
    <span className="orbit-sr-only" role="status">{notice}</span>
    {isCalendar ? <div className="calendar-layout">
      <MonthGrid calendar={calendar} month={month} today={today} selection={selectedDate} onDate={date => setDate(current => current === date ? '' : date)} onMonth={value => { setMonth(value); setDate(''); }} />
      {list}
    </div> : list}
    {editor && <EditorDialog title={editing ? `Editar ${words.singular}` : words.create} onClose={() => setEditor(null)} focusField>
      <form className="ws-form" onSubmit={save}>
        <Input label="Título" name="title" defaultValue={editing?.title} maxLength={limits.entryTitle} required error={error || undefined} onChange={() => setError('')} />
        <div className={kind === 'task' ? undefined : 'ws-form-row'}>
          <Input label={words.date} name="date" type="date" defaultValue={editing?.date ?? (isCalendar ? selectedDate : '')} required={kind !== 'task'} />
          {kind !== 'task' && <Input label="Horário" name="time" type="time" defaultValue={editing?.time ?? ''} />}
        </div>
        <label className="orbit-field"><span className="orbit-label">Disciplina</span><select className="orbit-input" name="subjectId" defaultValue={editing?.subjectId ?? ''}>
          <option value="">Sem disciplina</option>{subjects.map(subject => <option value={subject.id} key={subject.id}>{subject.name}</option>)}
        </select></label>
        {kind === 'exam' && <>
          <div className="ws-form-row ws-form-row-3">
            <Input label="Peso (%)" name="weight" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" defaultValue={editing?.weight?.toLocaleString('pt-BR') ?? ''} />
            <Input label="Nota máxima" name="maxGrade" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" defaultValue={(editing?.maxGrade ?? 10).toLocaleString('pt-BR')} />
            <Input label="Nota obtida" name="grade" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" defaultValue={editing?.grade?.toLocaleString('pt-BR') ?? ''} />
          </div>
          <label className="orbit-field"><span className="orbit-label">Tópicos cobrados</span><textarea className="orbit-input ws-textarea" name="topics" rows={3} maxLength={limits.topics} defaultValue={editing?.topics ?? ''} placeholder="Ex.: limites, derivadas e regra da cadeia" /></label>
        </>}
        <span className="orbit-sr-only" role="alert">{error}</span>
        <div className="ws-form-actions"><Button variant="secondary" onClick={() => setEditor(null)}>Cancelar</Button><Button type="submit">{editing ? 'Salvar alterações' : `Adicionar ${words.singular}`}</Button></div>
      </form>
    </EditorDialog>}
    {removing && <RemoveDialog name={removing.title} onClose={() => setRemoving(null)} onRemove={() => remove(removing.id)} />}
  </div>;
}
