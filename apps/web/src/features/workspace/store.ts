'use client';

import { useSyncExternalStore } from 'react';
import { createWorkspace, initialWorkspace, workspaceKey } from './workspace';
import { createLocalDay } from './local-day';
import { readFocus } from './pomodoro';
import { createSync, type SyncState, type SyncStatus } from './sync';

export type { ClassSlot, Entry, EntryKind, Subject, Focus, Workspace } from './workspace';
export { byDate, classConflicts, limits } from './workspace';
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

let owner: string | null = null;
const scoped = (key: string) => owner ? `${key}:${owner}` : key;

export const workspace = createWorkspace({ ...clock,
  uuid: () => crypto.randomUUID(),
  storage: {
    getItem: key => localStorage.getItem(scoped(key)),
    setItem: (key, value) => localStorage.setItem(scoped(key), value),
  },
});

/** Separa os registros do navegador por conta. O espaço anterior ao login passa para a primeira conta que entrar. */
export function setWorkspaceOwner(userId: string) {
  if (typeof window === 'undefined' || owner === userId) return;
  owner = userId;
  try {
    const legacy = localStorage.getItem(workspaceKey);
    if (legacy !== null && localStorage.getItem(scoped(workspaceKey)) === null) {
      localStorage.setItem(scoped(workspaceKey), legacy);
      localStorage.removeItem(workspaceKey);
    }
  } catch { /* Sem armazenamento, o espaço segue só em memória. */ }
  workspace.read();
  startSync(userId);
}

const syncListeners = new Set<() => void>();
let sync: ReturnType<typeof createSync> | undefined;
let stopResume: (() => void) | undefined;

async function accountRequest(init?: RequestInit) {
  const response = await fetch('/api/account/workspace', { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json' } });
  if (!response.ok && response.status !== 409) throw new Error(`Conta respondeu ${response.status}`);
  return response.json();
}

/** Liga o Workspace desta conta ao documento salvo nela, com o estado da sincronização guardado por conta. */
function startSync(userId: string) {
  sync?.stop();
  stopResume?.();
  const key = `orbit.sync.v1:${userId}`;
  sync = createSync({
    workspace,
    remote: { pull: () => accountRequest(), push: save => accountRequest({ method: 'PUT', body: JSON.stringify(save) }) },
    state: {
      read: (): SyncState => { try { return { revision: 0, dirty: false, ...JSON.parse(localStorage.getItem(key) ?? '{}') }; } catch { return { revision: 0, dirty: false }; } },
      write: state => { try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* A sincronização segue nesta sessão. */ } },
    },
    schedule: (callback, delay) => setTimeout(callback, delay),
    cancel: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
  });
  sync.subscribe(() => syncListeners.forEach(listener => listener()));
  const refresh = () => void sync?.refresh();
  const disconnect = onResume(refresh);
  window.addEventListener('online', refresh);
  stopResume = () => { disconnect(); window.removeEventListener('online', refresh); };
  void sync.start();
}

export function useSyncStatus() {
  return useSyncExternalStore(listener => { syncListeners.add(listener); return () => { syncListeners.delete(listener); }; },
    (): SyncStatus => sync?.status() ?? 'idle', (): SyncStatus => 'idle');
}
const day = createLocalDay({ ...clock, onResume });
let subscribers = 0;
let stopFocus: (() => void) | undefined;

function onStorage(event: StorageEvent) {
  if (event.key === scoped(workspaceKey) || event.key === null) workspace.refresh();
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
const idleFocus = readFocus(initialWorkspace, 0);
function subscribeFocus(listener: () => void) {
  const unsubscribe = subscribe(listener);
  const stopTick = workspace.pomodoro.onTick(listener);
  return () => { stopTick(); unsubscribe(); };
}
export function useFocus() {
  return useSyncExternalStore(subscribeFocus, workspace.pomodoro.read, () => idleFocus);
}
export function useLocalDate() {
  return useSyncExternalStore(day.subscribe, day.read, () => '');
}
