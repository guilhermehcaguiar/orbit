export function clock(start = new Date(2026, 10, 27, 12).getTime()) {
  let timestamp = start;
  let sequence = 0;
  const timers = new Map();
  const resumes = new Set();
  return {
    now: () => timestamp,
    setTimeout(callback, delay) {
      const id = ++sequence;
      timers.set(id, { callback, at: timestamp + delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    advance(milliseconds) {
      const target = timestamp + milliseconds;
      while (true) {
        const next = [...timers].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        timestamp = next[1].at;
        timers.delete(next[0]);
        next[1].callback();
      }
      timestamp = target;
    },
    jump(milliseconds) { timestamp += milliseconds; },
    resume() { resumes.forEach(listener => listener()); },
    onResume(listener) { resumes.add(listener); return () => resumes.delete(listener); },
    pending: () => timers.size,
    subscriptions: () => resumes.size,
  };
}

export function storage() {
  const values = new Map();
  let unavailable = false;
  return {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (unavailable) throw new Error('Storage quota exceeded');
      values.set(key, value);
    },
    failWrites(value) { unavailable = value; },
  };
}
