import { createPomodoro, type Clock, type Focus, type StudySession } from './pomodoro.ts';

export type { Focus } from './pomodoro.ts';
export interface Subject { id: string; name: string; teacher: string }
export type EntryKind = 'task' | 'exam' | 'event';
/** Aula semanal recorrente de uma Subject. `weekday` vai de 0 (segunda) a 6 (domingo). */
export interface ClassSlot { id: string; subjectId: string; weekday: number; start: string; end: string; room: string }
export interface Entry {
  id: string;
  kind: EntryKind;
  title: string;
  date: string;
  subjectId: string;
  done: boolean;
  /** Quando a tarefa foi concluída; nulo se aberta. */
  completedAt: number | null;
  /** Quando o registro foi criado; nulo nos registros anteriores a este campo. */
  createdAt: number | null;
  /** Horário `HH:MM` de provas e eventos; vazio quando não informado. */
  time: string;
  /** Prova: peso na média da disciplina, de 0 a 100; nulo sem peso definido. */
  weight: number | null;
  /** Prova: nota obtida, de 0 até `maxGrade`; nula antes do resultado. */
  grade: number | null;
  /** Prova: nota máxima; 10 por padrão. */
  maxGrade: number;
  /** Prova: tópicos cobrados. */
  topics: string;
}
export interface Workspace {
  name: string;
  focusMinutes: number;
  breakMinutes: number;
  /** Meta semanal de foco, em minutos. */
  weeklyGoalMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  cycle: number;
  subjects: Subject[];
  classes: ClassSlot[];
  entries: Entry[];
  sessions: StudySession[];
  focus: Focus | null;
}
export const workspaceKey = 'orbit.workspace.v1';
export const initialWorkspace: Workspace = {
  name: '', focusMinutes: 25, breakMinutes: 5, weeklyGoalMinutes: 300, longBreakMinutes: 15, cyclesBeforeLongBreak: 4, cycle: 0,
  subjects: [], classes: [], entries: [], sessions: [], focus: null,
};
function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function minutes(value: unknown, fallback: number, maximum: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= maximum ? value : fallback;
}
function text(value: unknown, maximum: number) {
  return typeof value === 'string' ? value.trim().slice(0, maximum) : '';
}
function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function entryKind(value: unknown): value is EntryKind {
  return value === 'task' || value === 'exam' || value === 'event';
}
/** Número entre 0 e `maximum`, com até duas casas decimais. */
function score(value: unknown, maximum: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= maximum && Math.round(value * 100) === value * 100;
}
function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}
/** Limites de texto do Workspace, também usados pelos formulários. */
export const limits = { subjectName: 100, teacher: 100, entryTitle: 140, displayName: 60, topics: 600, room: 60 } as const;

type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

/** Política única de Subject: o que é salvo e o que é lido do navegador passam por aqui. */
function checkSubject(input: Record<string, unknown>): Checked<Omit<Subject, 'id'>> {
  const name = text(input.name, limits.subjectName);
  if (!name) return { ok: false, error: 'Informe o nome da disciplina.' };
  return { ok: true, value: { name, teacher: text(input.teacher, limits.teacher) } };
}

const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Política única de aula: Subject existente, dia da semana e fim depois do início. */
function checkClass(input: Record<string, unknown>, subjectIds: ReadonlySet<string>): Checked<Omit<ClassSlot, 'id'>> {
  const { subjectId, weekday, start, end } = input;
  if (typeof subjectId !== 'string' || !subjectIds.has(subjectId)) return { ok: false, error: 'Escolha a disciplina da aula.' };
  if (typeof weekday !== 'number' || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { ok: false, error: 'Escolha o dia da semana.' };
  if (typeof start !== 'string' || typeof end !== 'string' || !clock.test(start) || !clock.test(end)) return { ok: false, error: 'Informe os horários de início e fim.' };
  if (end <= start) return { ok: false, error: 'O fim da aula precisa ser depois do início.' };
  return { ok: true, value: { subjectId, weekday, start, end, room: text(input.room, limits.room) } };
}

/** Aulas que se sobrepõem a esta no mesmo dia da semana. */
export function classConflicts(classes: ClassSlot[], candidate: Pick<ClassSlot, 'weekday' | 'start' | 'end'> & { id?: string }) {
  return classes.filter(item => item.id !== candidate.id && item.weekday === candidate.weekday && item.start < candidate.end && candidate.start < item.end);
}

/** Política única de Entry: data obrigatória exceto em tarefas, conclusão só em tarefas e Subject existente. */
function checkEntry(input: Record<string, unknown>, subjectIds: ReadonlySet<string>): Checked<Omit<Entry, 'id'>> {
  const title = text(input.title, limits.entryTitle);
  if (!title) return { ok: false, error: 'Informe um título.' };
  const { kind, date } = input;
  if (!entryKind(kind) || !(validDate(date) || (kind === 'task' && date === ''))) return { ok: false, error: 'Informe uma data válida.' };
  const time = typeof input.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(input.time) && kind !== 'task' ? input.time : '';
  const exam = kind === 'exam';
  const maxGrade = exam && score(input.maxGrade, 1000) && input.maxGrade > 0 ? input.maxGrade : 10;
  const weight = exam && score(input.weight, 100) ? input.weight : null;
  const grade = exam && score(input.grade, maxGrade) ? input.grade : null;
  if (exam && input.grade !== null && input.grade !== undefined && input.grade !== '' && grade === null) {
    return { ok: false, error: `Informe uma nota entre 0 e ${maxGrade}.` };
  }
  return { ok: true, value: { kind, title, date: date as string,
    subjectId: typeof input.subjectId === 'string' && subjectIds.has(input.subjectId) ? input.subjectId : '',
    done: kind === 'task' && input.done === true,
    completedAt: kind === 'task' && input.done === true && positive(input.completedAt) ? input.completedAt : null,
    createdAt: positive(input.createdAt) ? input.createdAt : null,
    time, weight, grade, maxGrade, topics: exam ? text(input.topics, limits.topics) : '' } };
}

function decode(raw: string | null): Workspace {
  if (!raw) return initialWorkspace;
  let saved: unknown;
  try { saved = JSON.parse(raw); } catch { return initialWorkspace; }
  if (!object(saved)) return initialWorkspace;
  const subjects: Subject[] = [];
  const ids = new Set<string>();
  for (const item of Array.isArray(saved.subjects) ? saved.subjects : []) {
    if (!object(item) || typeof item.id !== 'string' || !item.id || ids.has(item.id)) continue;
    const subject = checkSubject(item);
    if (!subject.ok) continue;
    ids.add(item.id);
    subjects.push({ id: item.id, ...subject.value });
  }
  const entries: Entry[] = [];
  const entryIds = new Set<string>();
  for (const item of Array.isArray(saved.entries) ? saved.entries : []) {
    if (!object(item) || typeof item.id !== 'string' || !item.id || entryIds.has(item.id)) continue;
    const entry = checkEntry(item, ids);
    if (!entry.ok) continue;
    entryIds.add(item.id);
    entries.push({ id: item.id, ...entry.value });
  }
  const classes: ClassSlot[] = [];
  const classIds = new Set<string>();
  for (const item of Array.isArray(saved.classes) ? saved.classes : []) {
    if (!object(item) || typeof item.id !== 'string' || !item.id || classIds.has(item.id)) continue;
    const slot = checkClass(item, ids);
    if (!slot.ok) continue;
    classIds.add(item.id);
    classes.push({ id: item.id, ...slot.value });
  }
  const sessions: StudySession[] = [];
  for (const item of Array.isArray(saved.sessions) ? saved.sessions : []) {
    if (object(item) && positive(item.endedAt) && positive(item.seconds) && item.seconds <= 7200) {
      sessions.push({ endedAt: item.endedAt, seconds: item.seconds,
        subjectId: typeof item.subjectId === 'string' && ids.has(item.subjectId) ? item.subjectId : '',
        entryId: typeof item.entryId === 'string' && entryIds.has(item.entryId) ? item.entryId : '' });
    }
  }
  const candidate = saved.focus;
  const focus: Focus | null = object(candidate)
    && (candidate.mode === 'focus' || candidate.mode === 'break' || candidate.mode === 'long')
    && positive(candidate.seconds) && candidate.seconds <= 7200
    && positive(candidate.remaining) && candidate.remaining <= candidate.seconds
    && (candidate.endsAt === null || positive(candidate.endsAt))
    ? { mode: candidate.mode, seconds: candidate.seconds, remaining: candidate.remaining, endsAt: candidate.endsAt,
      subjectId: typeof candidate.subjectId === 'string' && ids.has(candidate.subjectId) ? candidate.subjectId : '',
      entryId: typeof candidate.entryId === 'string' && entryIds.has(candidate.entryId) ? candidate.entryId : '' } : null;
  return { name: text(saved.name, limits.displayName), focusMinutes: minutes(saved.focusMinutes, 25, 120),
    breakMinutes: minutes(saved.breakMinutes, 5, 60), weeklyGoalMinutes: minutes(saved.weeklyGoalMinutes, 300, 3000),
    longBreakMinutes: minutes(saved.longBreakMinutes, 15, 90), cyclesBeforeLongBreak: Math.max(2, minutes(saved.cyclesBeforeLongBreak, 4, 8)),
    cycle: typeof saved.cycle === 'number' && Number.isInteger(saved.cycle) && saved.cycle >= 0 && saved.cycle <= 20 ? saved.cycle : 0,
    subjects, classes, entries, sessions, focus };
}

export function createWorkspace(dependencies: Clock & {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  uuid: () => string;
}) {
  const { storage, uuid } = dependencies;
  let snapshot = initialWorkspace;
  let rawSnapshot: string | null = null;
  let memoryOnly = false;
  const listeners = new Set<() => void>();
  function read() {
    if (memoryOnly) return snapshot;
    try {
      const raw = storage.getItem(workspaceKey);
      if (raw !== rawSnapshot) { snapshot = decode(raw); rawSnapshot = raw; }
    } catch { /* Keep the session usable when browser storage is unavailable. */ }
    return snapshot;
  }
  function notify() { listeners.forEach(listener => listener()); }
  function update(change: (current: Workspace) => Workspace) {
    const current = read();
    const next = change(current);
    if (next === current) return;
    snapshot = next;
    try {
      const raw = JSON.stringify(next);
      storage.setItem(workspaceKey, raw);
      rawSnapshot = raw;
      memoryOnly = false;
    } catch { memoryOnly = true; }
    notify();
  }
  const pomodoro = createPomodoro({ ...dependencies, read, update });
  return {
    read,
    pomodoro,
    isMemoryOnly: () => memoryOnly,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    refresh() { read(); pomodoro.refresh(); notify(); },
    /** Substitui o Workspace por um documento recebido de fora (a conta), normalizado como uma leitura do navegador. */
    load(document: unknown) {
      update(() => decode(JSON.stringify(document ?? null)));
      pomodoro.refresh();
    },
    saveSubject(input: { id?: string; name: string; teacher: string }) {
      const checked = checkSubject(input);
      if (!checked.ok) throw new Error(checked.error);
      const subject = { id: input.id ?? uuid(), ...checked.value };
      update(current => {
        if (input.id && !current.subjects.some(item => item.id === input.id)) throw new Error('Esta disciplina foi removida.');
        return { ...current, subjects: input.id ? current.subjects.map(item => item.id === input.id ? subject : item) : [...current.subjects, subject] };
      });
      return subject;
    },
    removeSubject(id: string) {
      update(current => ({ ...current, subjects: current.subjects.filter(item => item.id !== id),
        classes: current.classes.filter(item => item.subjectId !== id),
        entries: current.entries.map(item => item.subjectId === id ? { ...item, subjectId: '' } : item),
        sessions: current.sessions.map(item => item.subjectId === id ? { ...item, subjectId: '' } : item),
        focus: current.focus?.subjectId === id ? { ...current.focus, subjectId: '' } : current.focus }));
    },
    saveEntry(input: { id?: string; kind: EntryKind; title: string; date: string; subjectId: string;
      time?: string; weight?: number | null; grade?: number | null; maxGrade?: number; topics?: string }) {
      const id = input.id ?? uuid();
      let entry: Entry | undefined;
      update(current => {
        const existing = input.id ? current.entries.find(item => item.id === input.id) : undefined;
        if (input.id && !existing) throw new Error('Este registro foi removido.');
        if (existing && existing.kind !== input.kind) throw new Error('O tipo do registro não pode ser alterado.');
        const checked = checkEntry({ ...input, done: existing?.done ?? false, completedAt: existing?.completedAt ?? null,
          createdAt: existing ? existing.createdAt : dependencies.now() }, new Set(current.subjects.map(subject => subject.id)));
        if (!checked.ok) throw new Error(checked.error);
        entry = { id, ...checked.value };
        const saved = entry;
        return { ...current, entries: existing ? current.entries.map(item => item.id === id ? saved : item) : [...current.entries, saved] };
      });
      return entry as Entry;
    },
    saveClass(input: { id?: string; subjectId: string; weekday: number; start: string; end: string; room: string }) {
      const id = input.id ?? uuid();
      let slot: ClassSlot | undefined;
      update(current => {
        if (input.id && !current.classes.some(item => item.id === input.id)) throw new Error('Esta aula foi removida.');
        const checked = checkClass(input, new Set(current.subjects.map(subject => subject.id)));
        if (!checked.ok) throw new Error(checked.error);
        slot = { id, ...checked.value };
        const saved = slot;
        return { ...current, classes: input.id ? current.classes.map(item => item.id === id ? saved : item) : [...current.classes, saved] };
      });
      return slot as ClassSlot;
    },
    removeClass(id: string) { update(current => ({ ...current, classes: current.classes.filter(item => item.id !== id) })); },
    removeEntry(id: string) {
      update(current => ({ ...current, entries: current.entries.filter(item => item.id !== id),
        sessions: current.sessions.map(item => item.entryId === id ? { ...item, entryId: '' } : item),
        focus: current.focus?.entryId === id ? { ...current.focus, entryId: '' } : current.focus }));
    },
    toggleTask(id: string) {
      update(current => ({ ...current, entries: current.entries.map(item => item.id === id && item.kind === 'task'
        ? { ...item, done: !item.done, completedAt: item.done ? null : dependencies.now() } : item) }));
    },
    savePreferences(input: { name: string; focusMinutes: number; breakMinutes: number; weeklyGoalMinutes?: number; longBreakMinutes?: number; cyclesBeforeLongBreak?: number }) {
      if (input.longBreakMinutes !== undefined && minutes(input.longBreakMinutes, 0, 90) === 0) throw new Error('Informe uma pausa longa entre 1 e 90 minutos.');
      if (input.cyclesBeforeLongBreak !== undefined && (minutes(input.cyclesBeforeLongBreak, 0, 8) < 2)) throw new Error('Informe de 2 a 8 sessões antes da pausa longa.');
      if (minutes(input.focusMinutes, 0, 120) === 0 || minutes(input.breakMinutes, 0, 60) === 0) throw new Error('Informe durações inteiras dentro dos limites.');
      if (input.weeklyGoalMinutes !== undefined && minutes(input.weeklyGoalMinutes, 0, 3000) === 0) throw new Error('Informe uma meta semanal entre 1 e 3000 minutos.');
      update(current => ({ ...current, ...input, name: text(input.name, limits.displayName) }));
    },
  };
}

export function byDate(a: Entry, b: Entry) {
  return (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31');
}
