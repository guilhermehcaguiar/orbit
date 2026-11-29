export interface ApiEnvironment {
  NODE_ENV: 'development' | 'test' | 'production';
  API_PORT: number;
  FRONTEND_URL: string;
  DATABASE_URL: string;
  AUTH_ISSUER?: string;
}

export function validateEnvironment(values: Record<string, unknown>): ApiEnvironment {
  const environment = values.NODE_ENV ?? 'development';
  if (environment !== 'development' && environment !== 'test' && environment !== 'production') {
    throw new Error('Configuração inválida: NODE_ENV deve ser development, test ou production.');
  }

  const portKey = values.PORT === undefined ? 'API_PORT' : 'PORT';
  const rawPort = values[portKey] === undefined ? '3001' : values[portKey];
  const portText = typeof rawPort === 'string' || typeof rawPort === 'number' ? String(rawPort) : '';
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Configuração inválida: ${portKey} deve ser um inteiro entre 1 e 65535.`);
  }

  const origin = values.FRONTEND_URL ?? 'http://localhost:3000';
  if (typeof origin !== 'string') {
    throw new Error('Configuração inválida: FRONTEND_URL deve ser uma origem HTTP ou HTTPS.');
  }
  try {
    const url = new URL(origin);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash || url.origin !== origin) {
      throw new Error('invalid origin');
    }
  } catch {
    throw new Error('Configuração inválida: FRONTEND_URL deve ser uma origem HTTP ou HTTPS sem caminho, credenciais ou wildcard.');
  }

  const databaseUrl = values.DATABASE_URL;
  if (databaseUrl !== undefined && typeof databaseUrl !== 'string') {
    throw new Error('Configuração inválida: DATABASE_URL deve ser uma string.');
  }
  if (databaseUrl !== undefined && databaseUrl !== '' && !databaseUrl.startsWith('postgresql://') && !databaseUrl.startsWith('postgres://')) {
    throw new Error('Configuração inválida: DATABASE_URL deve ser uma URL PostgreSQL válida.');
  }

  const issuer = values.AUTH_ISSUER;
  if (issuer !== undefined && issuer !== '') {
    if (typeof issuer !== 'string') throw new Error('AUTH_ISSUER must be an HTTPS origin.');
    const url = new URL(issuer);
    if (url.protocol !== 'https:' || url.origin !== issuer) throw new Error('AUTH_ISSUER must be an HTTPS origin.');
  }
  return { NODE_ENV: environment, API_PORT: port, FRONTEND_URL: origin, DATABASE_URL: databaseUrl ?? '',
    ...(issuer ? { AUTH_ISSUER: issuer as string } : {}) };
}
