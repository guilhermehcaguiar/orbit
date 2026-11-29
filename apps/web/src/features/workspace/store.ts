'use client';

import { useSyncExternalStore } from 'react';
import { createWorkspace, initialWorkspace, workspaceKey } from './workspace';
import { createLocalDay } from './local-day';

export type { Entry, EntryKind, Subject, Focus, Workspace } from './workspace';
export { byDate } from './workspace';
export { localDate, displayDate } from './local-day';

const clock = {
  now: () => Date.now(),
  setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
  clearTimeout: (timer: ReturnType<typeof setTimeout>) => clearTimeout(timer),
};

function onResume(listener: () => void) {
  const onVisibility = () => { if (document.visibilityState === 'visible') listener(); };
  window.addEventListener('focus', listener);
  window.addEventListener('pageshow', listener);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    window.removeEventListener('focus', listener);
    window.removeEventListener('pageshow', listener);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

export const workspace = createWorkspace({ ...clock,
  uuid: () => crypto.randomUUID(),
  storage: {
    getItem: key => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  },
});
const day = createLocalDay({ ...clock, onResume });
let subscribers = 0;
let stopFocus: (() => void) | undefined;

function onStorage(event: StorageEvent) {
  if (event.key === workspaceKey || event.key === null) workspace.refresh();
}

function subscribe(listener: () => void) {
  const unsubscribe = workspace.subscribe(listener);
  if (subscribers++ === 0) {
    window.addEventListener('storage', onStorage);
    stopFocus = watchFocus();
  }
  return () => {
    unsubscribe();
    if (--subscribers === 0) {
      window.removeEventListener('storage', onStorage);
      stopFocus?.();
      stopFocus = undefined;
    }
  };
}

function watchFocus() {
  const stop = workspace.pomodoro.watch();
  const disconnect = onResume(workspace.refresh);
  return () => { stop(); disconnect(); };
}

export function useWorkspace() {
  return useSyncExternalStore(subscribe, workspace.read, () => initialWorkspace);
}
export function useMemoryOnly() {
  return useSyncExternalStore(subscribe, workspace.isMemoryOnly, () => false);
}
export function useLocalDate() {
  return useSyncExternalStore(day.subscribe, day.read, () => '');
}
