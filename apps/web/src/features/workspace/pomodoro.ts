export interface Focus {
  mode: 'focus' | 'break';
  seconds: number;
  remaining: number;
  endsAt: number | null;
}
export interface StudySession { endedAt: number; seconds: number }
interface FocusState {
  focus: Focus | null;
  focusMinutes: number;
  breakMinutes: number;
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

export function readFocus({ focus }: FocusState, now = Date.now()) {
  if (!focus) return null;
  const remaining = secondsRemaining(focus, now);
  return { mode: focus.mode, running: focus.endsAt !== null, deadline: focus.endsAt,
    remaining, progress: Math.min(100, (remaining / focus.seconds) * 100) };
}

// Persistence belongs to the workspace; transitions and deadlines belong here.
export function createPomodoro<State extends FocusState>(dependencies: Clock & {
  read: () => State;
  update: (change: (state: State) => State) => void;
}) {
  const { read, update, now, setTimeout: schedule, clearTimeout: unschedule } = dependencies;
  let watching = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function settle() {
    update(state => {
      const focus = state.focus;
      if (!focus || focus.endsAt === null || focus.endsAt > now()) return state;
      return { ...state, focus: null, sessions: focus.mode === 'focus'
        ? [...state.sessions, { endedAt: focus.endsAt, seconds: focus.seconds }] : state.sessions };
    });
  }
  function refresh() {
    if (timer !== undefined) unschedule(timer);
    timer = undefined;
    settle();
    const endsAt = read().focus?.endsAt;
    // A large backwards clock adjustment must not overflow browser timeout limits.
    if (watching && endsAt != null) timer = schedule(refresh, Math.min(2_147_483_647, Math.max(0, endsAt - now())));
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
    start(mode: Focus['mode']) {
      change(state => {
        if (state.focus) return state;
        const seconds = (mode === 'focus' ? state.focusMinutes : state.breakMinutes) * 60;
        return { ...state, focus: { mode, seconds, remaining: seconds, endsAt: now() + seconds * 1000 } };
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
    remaining() {
      const state = read();
      const focus = state.focus;
      if (!focus) return state.focusMinutes * 60;
      return focus.endsAt === null ? focus.remaining
        : Math.max(0, Math.min(focus.remaining, Math.ceil((focus.endsAt - now()) / 1000)));
    },
  };
}
