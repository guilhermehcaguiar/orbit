import type { WorkspaceSave, WorkspaceSaveResult, WorkspaceSnapshot } from '@orbit/contracts';
import type { Workspace } from './workspace.ts';

/**
 * Sincronização do Workspace com a conta: o navegador continua sendo a cópia de trabalho e o documento da conta
 * acompanha cada alteração. Edições feitas em outro aparelho entram na próxima leitura; edições concorrentes são
 * unidas por registro, ficando a versão deste aparelho quando os dois mudaram o mesmo item.
 */

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline';
export interface SyncState { revision: number; dirty: boolean }

export interface SyncDependencies {
  workspace: { read: () => Workspace; load: (document: unknown) => void; subscribe: (listener: () => void) => () => void };
  remote: { pull: () => Promise<WorkspaceSnapshot>; push: (save: WorkspaceSave) => Promise<WorkspaceSaveResult> };
  state: { read: () => SyncState; write: (state: SyncState) => void };
  schedule: (callback: () => void, delay: number) => unknown;
  cancel: (handle: unknown) => void;
  delay?: number;
}

type Doc = Record<string, unknown>;
const list = (value: unknown): Doc[] => Array.isArray(value) ? value.filter((item): item is Doc => typeof item === 'object' && item !== null) : [];
const name = (item: Doc) => typeof item.name === 'string' ? item.name.trim().toLocaleLowerCase('pt-BR') : '';

/** Une dois documentos: registros dos dois lados por id, este aparelho vence no mesmo id e nas preferências. */
export function mergeDocuments(local: Doc, remote: Doc): Doc {
  const byId = (key: string) => {
    const merged = new Map<unknown, Doc>();
    for (const item of list(remote[key])) merged.set(item.id, item);
    for (const item of list(local[key])) merged.set(item.id, item);
    return [...merged.values()];
  };
  const localNames = new Set(list(local.subjects).map(name));
  const localIds = new Set(list(local.subjects).map(item => item.id));
  const subjects = byId('subjects').filter(item => localIds.has(item.id) || !localNames.has(name(item)));
  const sessions = new Map<string, Doc>();
  for (const item of [...list(remote.sessions), ...list(local.sessions)]) sessions.set(`${String(item.endedAt)}:${String(item.seconds)}`, item);
  return { ...remote, ...local, subjects, entries: byId('entries'), sessions: [...sessions.values()] };
}

export function createSync({ workspace, remote, state, schedule, cancel, delay = 1200 }: SyncDependencies) {
  const listeners = new Set<() => void>();
  let status: SyncStatus = 'idle';
  let applying = false;
  let pushing = false;
  let pending = false;
  let changes = 0;
  let timer: unknown;
  let stopped = false;

  const setStatus = (next: SyncStatus) => { if (next !== status) { status = next; listeners.forEach(listener => listener()); } };
  const document = () => workspace.read() as unknown as Doc;
  function apply(next: unknown) {
    applying = true;
    try { workspace.load(next); } finally { applying = false; }
  }
  function schedulePush() {
    if (timer !== undefined) cancel(timer);
    timer = schedule(() => { timer = undefined; void push(); }, delay);
  }
  const unsubscribe = workspace.subscribe(() => {
    if (applying || stopped) return;
    changes++;
    state.write({ ...state.read(), dirty: true });
    schedulePush();
  });

  async function push() {
    if (stopped) return;
    if (pushing) { pending = true; return; }
    pushing = true;
    setStatus('syncing');
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const seen = changes;
        const result = await remote.push({ document: document(), revision: state.read().revision });
        if (result.saved) {
          state.write({ revision: result.revision, dirty: changes !== seen });
          break;
        }
        apply(mergeDocuments(document(), result.document));
        state.write({ revision: result.revision, dirty: true });
      }
      setStatus(state.read().dirty ? 'syncing' : 'synced');
    } catch {
      setStatus('offline');
    } finally {
      pushing = false;
      if (pending) { pending = false; void push(); }
    }
  }

  return {
    status: () => status,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    /** Primeira leitura da conta: adota o documento dela, envia o deste aparelho ou une os dois. */
    async start() {
      setStatus('syncing');
      try {
        const snapshot = await remote.pull();
        const saved = state.read();
        if (snapshot.revision === 0) {
          if (snapshot.document) apply(mergeDocuments(document(), snapshot.document));
          state.write({ revision: 0, dirty: true });
          await push();
        } else if (!saved.dirty) {
          apply(snapshot.document);
          state.write({ revision: snapshot.revision, dirty: false });
          setStatus('synced');
        } else if (saved.revision === snapshot.revision) {
          await push();
        } else {
          apply(mergeDocuments(document(), snapshot.document ?? {}));
          state.write({ revision: snapshot.revision, dirty: true });
          await push();
        }
      } catch {
        setStatus('offline');
      }
    },
    /** Ao voltar à aba: envia o que ficou pendente ou traz o que outro aparelho gravou. */
    async refresh() {
      if (stopped || pushing) return;
      if (state.read().dirty) { await push(); return; }
      try {
        const snapshot = await remote.pull();
        if (snapshot.revision !== state.read().revision && !state.read().dirty && snapshot.document) {
          apply(snapshot.document);
          state.write({ revision: snapshot.revision, dirty: false });
        }
        setStatus('synced');
      } catch {
        setStatus('offline');
      }
    },
    stop() {
      stopped = true;
      if (timer !== undefined) cancel(timer);
      unsubscribe();
    },
  };
}
