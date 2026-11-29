import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { AuthService, type Identity } from './auth.service.js';

export type AuthenticatedRequest = FastifyRequest & { identity: Identity };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.identity = await this.auth.authenticate(request.headers.authorization);
    return true;
  }
}
