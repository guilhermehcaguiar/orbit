export interface Focus {
  /** Foco, pausa curta ou pausa longa. */
  mode: 'focus' | 'break' | 'long';
  /** Subject estudada nesta sessão; vazio quando não vinculada. */
  subjectId: string;
  /** Tarefa ou prova estudada nesta sessão; vazio quando não vinculada. */
  entryId: string;
  seconds: number;
  remaining: number;
  endsAt: number | null;
}
export interface StudySession { endedAt: number; seconds: number; subjectId: string; entryId: string }
interface FocusState {
  focus: Focus | null;
  focusMinutes: number;
  breakMinutes: number;
  longBreakMinutes: number;
  /** Sessões de foco antes de uma pausa longa. */
  cyclesBeforeLongBreak: number;
  /** Sessões de foco concluídas desde a última pausa longa. */
  cycle: number;
  sessions: StudySession[];
}
export interface Clock {
  now: () => number;
  setTimeout: (callback: () => void, delay: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (timer: ReturnType<typeof setTimeout>) => void;
}

function secondsRemaining(focus: Focus, now: number) {
  if (focus.endsAt === null) return focus.remaining;
  return Math.max(0, Math.min(focus.remaining, Math.ceil((focus.endsAt - now) / 1000)));
}

export interface FocusReading {
  state: 'idle' | 'running' | 'paused';
  mode: Focus['mode'];
  subjectId: string;
  entryId: string;
  /** Pausa que o botão de pausa vai iniciar agora. */
  nextBreak: 'break' | 'long';
  /** Segundos restantes; parado, a duração de foco configurada. */
  remaining: number;
  /** Percentual restante, de 100 a 0. */
  progress: number;
  countdown: string;
  status: string;
}

const statusLabels = { idle: 'Pronto para começar', running: 'Em andamento', paused: 'Pausado' };

/** Leitura do Pomodoro em um instante: o que a tela mostra e o que os testes verificam. */
export function readFocus({ focus, focusMinutes, cycle, cyclesBeforeLongBreak }: FocusState, now: number): FocusReading {
  const state = !focus ? 'idle' : focus.endsAt === null ? 'paused' : 'running';
  const remaining = focus ? secondsRemaining(focus, now) : focusMinutes * 60;
  return { state, mode: focus?.mode ?? 'focus', subjectId: focus?.subjectId ?? '', entryId: focus?.entryId ?? '',
    nextBreak: cycle >= cyclesBeforeLongBreak ? 'long' : 'break', remaining,
    progress: focus ? Math.min(100, (remaining / focus.seconds) * 100) : 100,
    countdown: `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`,
    status: statusLabels[state] };
}

const sameReading = (a: FocusReading, b: FocusReading) => a.state === b.state && a.mode === b.mode && a.subjectId === b.subjectId && a.entryId === b.entryId && a.nextBreak === b.nextBreak && a.remaining === b.remaining && a.progress === b.progress;

// Persistence belongs to the workspace; transitions and deadlines belong here.
export function createPomodoro<State extends FocusState>(dependencies: Clock & {
  read: () => State;
  update: (change: (state: State) => State) => void;
}) {
  const { read, update, now, setTimeout: schedule, clearTimeout: unschedule } = dependencies;
  let watching = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tickListeners = new Set<() => void>();
  let tickTimer: ReturnType<typeof setTimeout> | undefined;
  let reading: FocusReading | undefined;
  /** Enquanto há quem observe e o cronômetro corre, avisa a cada virada de segundo. */
  function scheduleTick() {
    if (tickTimer !== undefined) unschedule(tickTimer);
    tickTimer = undefined;
    const endsAt = read().focus?.endsAt;
    if (!tickListeners.size || endsAt == null) return;
    const delay = (endsAt - now()) % 1000 || 1000;
    tickTimer = schedule(() => { tickListeners.forEach(listener => listener()); scheduleTick(); }, Math.max(1, delay));
  }
  function settle() {
    update(state => {
      const focus = state.focus;
      if (!focus || focus.endsAt === null || focus.endsAt > now()) return state;
      if (focus.mode !== 'focus') return { ...state, focus: null };
      return { ...state, focus: null, cycle: state.cycle + 1,
        sessions: [...state.sessions, { endedAt: focus.endsAt, seconds: focus.seconds, subjectId: focus.subjectId, entryId: focus.entryId }] };
    });
  }
  function refresh() {
    if (timer !== undefined) unschedule(timer);
    timer = undefined;
    settle();
    const endsAt = read().focus?.endsAt;
    // A large backwards clock adjustment must not overflow browser timeout limits.
    if (watching && endsAt != null) timer = schedule(refresh, Math.min(2_147_483_647, Math.max(0, endsAt - now())));
    scheduleTick();
  }
  function change(transition: (state: State) => State) {
    settle();
    update(transition);
    refresh();
  }
  return {
    refresh,
    watch() {
      watching++;
      refresh();
      return () => {
        watching--;
        if (!watching && timer !== undefined) { unschedule(timer); timer = undefined; }
      };
    },
    /** Inicia foco (vinculado a uma Subject e, opcionalmente, a uma tarefa ou prova) ou pausa; a pausa vira longa ao fim do ciclo. */
    start(requested: 'focus' | 'break', link: { subjectId?: string; entryId?: string } = {}) {
      change(state => {
        if (state.focus) return state;
        const mode: Focus['mode'] = requested === 'break' && state.cycle >= state.cyclesBeforeLongBreak ? 'long' : requested;
        const seconds = (mode === 'focus' ? state.focusMinutes : mode === 'long' ? state.longBreakMinutes : state.breakMinutes) * 60;
        const linked = mode === 'focus';
        return { ...state, cycle: mode === 'long' ? 0 : state.cycle,
          focus: { mode, subjectId: linked ? link.subjectId ?? '' : '', entryId: linked ? link.entryId ?? '' : '', seconds, remaining: seconds, endsAt: now() + seconds * 1000 } };
      });
    },
    pause() {
      change(state => {
        const focus = state.focus;
        if (!focus || focus.endsAt === null) return state;
        return { ...state, focus: { ...focus, remaining: secondsRemaining(focus, now()), endsAt: null } };
      });
    },
    resume() {
      change(state => {
        const focus = state.focus;
        if (!focus || focus.endsAt !== null) return state;
        return { ...state, focus: { ...focus, endsAt: now() + focus.remaining * 1000 } };
      });
    },
    cancel() { change(state => state.focus ? { ...state, focus: null } : state); },
    /** Leitura atual com o relógio injetado. Retorna o mesmo objeto enquanto nada visível mudar. */
    read() {
      const next = readFocus(read(), now());
      if (!reading || !sameReading(reading, next)) reading = next;
      return reading;
    },
    onTick(listener: () => void) {
      tickListeners.add(listener);
      if (tickListeners.size === 1) scheduleTick();
      return () => {
        tickListeners.delete(listener);
        if (!tickListeners.size) scheduleTick();
      };
    },
  };
}
