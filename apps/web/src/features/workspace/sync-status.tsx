'use client';

import { useSyncStatus } from './store';

const labels = { idle: 'Registros salvos neste navegador', syncing: 'Sincronizando com a conta…', synced: 'Sincronizado com a conta', offline: 'Sem conexão: as alterações serão enviadas depois' };

export function SyncStatusText() {
  return <span role="status">{labels[useSyncStatus()]}</span>;
}
