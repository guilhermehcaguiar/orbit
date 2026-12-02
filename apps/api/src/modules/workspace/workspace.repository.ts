import { Injectable } from '@nestjs/common';
import type { WorkspaceSaveResult, WorkspaceSnapshot } from '@orbit/contracts';
import type { Identity } from '#app/modules/auth/auth.service';
import { UserDatabase } from '#app/database/user-database';

type Row = { document: Record<string, unknown>; revision: number };

@Injectable()
export class WorkspaceRepository {
  constructor(private readonly database: UserDatabase) {}

  /** O documento da conta. Sem documento, oferece as disciplinas salvas antes da sincronização como ponto de partida. */
  read(identity: Identity): Promise<WorkspaceSnapshot> {
    return this.database.run(identity, async (client, userId) => {
      const saved = await client.query<Row>('SELECT document, revision FROM workspaces WHERE user_id = $1', [userId]);
      if (saved.rows[0]) return saved.rows[0];
      const subjects = await client.query<{ id: string; name: string; teacher: string }>(
        'SELECT id, name, teacher FROM subjects WHERE user_id = $1 ORDER BY created_at, id', [userId]);
      return { document: subjects.rows.length ? { subjects: subjects.rows } : null, revision: 0 };
    });
  }

  /** Grava só se a revisão no servidor ainda for a que o aparelho conhecia; senão devolve o documento atual. */
  save(identity: Identity, document: Record<string, unknown>, revision: number): Promise<WorkspaceSaveResult> {
    return this.database.run(identity, async (client, userId) => {
      const written = revision === 0
        ? await client.query<{ revision: number }>(
          'INSERT INTO workspaces (user_id, document) VALUES ($1, $2::jsonb) ON CONFLICT (user_id) DO NOTHING RETURNING revision', [userId, JSON.stringify(document)])
        : await client.query<{ revision: number }>(
          'UPDATE workspaces SET document = $1::jsonb, revision = revision + 1, updated_at = now() WHERE user_id = $2 AND revision = $3 RETURNING revision',
          [JSON.stringify(document), userId, revision]);
      if (written.rows[0]) return { saved: true, revision: written.rows[0].revision };
      const current = await client.query<Row>('SELECT document, revision FROM workspaces WHERE user_id = $1', [userId]);
      return current.rows[0] ? { saved: false, ...current.rows[0] } : { saved: false, document: {}, revision: 0 };
    });
  }
}
