import type { Clock } from './pomodoro.ts';

export function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
/** Meio-dia local da data `AAAA-MM-DD`: evita que mudanças de horário de verão troquem o dia. */
export function atLocalNoon(date: string) {
  return new Date(`${date}T12:00:00`);
}
export function displayDate(date: string) {
  return date ? atLocalNoon(date).toLocaleDateString('pt-BR') : 'Sem prazo';
}
export function createLocalDay(clock: Clock & { onResume: (listener: () => void) => () => void }) {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disconnect: (() => void) | undefined;
  let current = '';
  const read = () => localDate(new Date(clock.now()));
  function refresh() {
    if (timer !== undefined) clock.clearTimeout(timer);
    const next = read();
    if (next !== current) { current = next; listeners.forEach(listener => listener()); }
    if (listeners.size) {
      const date = new Date(clock.now());
      // Local midnight also accounts for daylight saving changes.
      const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
      timer = clock.setTimeout(refresh, Math.max(1, midnight.getTime() - clock.now()));
    }
  }
  return {
    read,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) { current = read(); disconnect = clock.onResume(refresh); refresh(); }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          if (timer !== undefined) clock.clearTimeout(timer);
          timer = undefined;
          disconnect?.();
          disconnect = undefined;
        }
      };
    },
  };
}
