import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { ApiEnvironment } from '#app/config/environment';

export interface Identity { issuer: string; subject: string }

@Injectable()
export class AuthService {
  private readonly issuer: string | undefined;
  private readonly keys: ReturnType<typeof createRemoteJWKSet> | undefined;
  constructor(private readonly config: ConfigService<ApiEnvironment, true>) {
    this.issuer = config.get('AUTH_ISSUER', { infer: true });
    if (this.issuer) this.keys = createRemoteJWKSet(new URL('/.well-known/jwks.json', this.issuer));
  }

  async authenticate(authorization: string | undefined): Promise<Identity> {
    if (!this.keys || !this.issuer || !authorization?.startsWith('Bearer ') || authorization.length > 16_384) {
      throw new UnauthorizedException('Sessão ausente ou inválida.');
    }
    try {
      const { payload } = await jwtVerify(authorization.slice(7), this.keys, {
        issuer: this.issuer, algorithms: ['RS256'], requiredClaims: ['sub', 'exp', 'iat', 'sid', 'azp'],
      });
      if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 512 || typeof payload.sid !== 'string' || !payload.sid
        || payload.azp !== this.config.get('FRONTEND_URL', { infer: true }) || payload.sts === 'pending') {
        throw new Error('Invalid session claims');
      }
      return { issuer: this.issuer, subject: payload.sub };
    } catch {
      throw new UnauthorizedException('Sessão ausente ou inválida.');
    }
  }
}
