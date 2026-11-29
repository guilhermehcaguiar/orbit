import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { Identity } from '#app/modules/auth/auth.service';
import { DatabaseService } from './database.service.js';

@Injectable()
export class UserDatabase {
  constructor(private readonly database: DatabaseService) {}

  async run<T>(identity: Identity, operation: (client: PoolClient, userId: string) => Promise<T>): Promise<T> {
    const pool = this.database.getClient();
    if (!pool) throw new ServiceUnavailableException('Persistência indisponível.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const role = await client.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
        'SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user',
      );
      if (!role.rows[0] || role.rows[0].rolsuper || role.rows[0].rolbypassrls) {
        throw new ServiceUnavailableException('O banco requer um papel de runtime sem bypass de RLS.');
      }
      await client.query("SELECT set_config('orbit.issuer', $1, true), set_config('orbit.subject', $2, true)", [identity.issuer, identity.subject]);
      const result = await client.query<{ id: string }>(
        `INSERT INTO user_identities (issuer, external_id) VALUES ($1, $2)
         ON CONFLICT (issuer, external_id) DO UPDATE SET external_id = EXCLUDED.external_id RETURNING id`,
        [identity.issuer, identity.subject],
      );
      const userId = result.rows[0]?.id;
      if (!userId) throw new Error('Identity resolution failed');
      await client.query("SELECT set_config('orbit.user_id', $1, true)", [userId]);
      const value = await operation(client, userId);
      await client.query('COMMIT');
      return value;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
}
