import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnvironment } from '#app/config/environment';
import { DatabaseService } from '#app/database/database.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly config: ConfigService<ApiEnvironment, true>,
    private readonly database: DatabaseService,
  ) {}

  async deploymentReadiness() {
    const revision = process.env.RENDER_GIT_COMMIT ?? process.env.ORBIT_DEPLOY_REVISION;
    const pool = this.database.getClient();
    if (!revision || !/^[a-f0-9]{40}$/.test(revision) || !pool || !this.config.get('AUTH_ISSUER', { infer: true })) return null;
    try {
      const query = {
        text: `SELECT NOT rolsuper AND NOT rolbypassrls
          AND row_security_active('public.user_identities'::regclass)
          AND row_security_active('public.subjects'::regclass)
          AND row_security_active('public.workspaces'::regclass)
          AND has_table_privilege('public.user_identities', 'SELECT')
          AND has_table_privilege('public.user_identities', 'INSERT')
          AND has_table_privilege('public.user_identities', 'UPDATE')
          AND has_table_privilege('public.subjects', 'SELECT')
          AND has_table_privilege('public.subjects', 'INSERT')
          AND has_table_privilege('public.subjects', 'UPDATE')
          AND has_table_privilege('public.subjects', 'DELETE')
          AND has_table_privilege('public.workspaces', 'SELECT')
          AND has_table_privilege('public.workspaces', 'INSERT')
          AND has_table_privilege('public.workspaces', 'UPDATE') AS ready
          FROM pg_roles WHERE rolname = current_user`,
        query_timeout: 3000,
      };
      const result = await pool.query<{ ready: boolean }>(query);
      return result.rows[0]?.ready ? { revision, database: 'up' } : null;
    } catch {
      return null;
    }
  }

  getHealth(): {
    status: 'ok';
    service: 'orbit-api';
    environment: ApiEnvironment['NODE_ENV'];
    database?: 'up' | 'down';
  } {
    const health: {
      status: 'ok';
      service: 'orbit-api';
      environment: ApiEnvironment['NODE_ENV'];
      database?: 'up' | 'down';
    } = {
      status: 'ok',
      service: 'orbit-api',
      environment: this.config.get('NODE_ENV', { infer: true }),
    };

    if (this.database.getDatabase()) {
      health.database = this.database.isConnected() ? 'up' : 'down';
    }

    return health;
  }
}
