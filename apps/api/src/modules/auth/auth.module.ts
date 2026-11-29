import { Module } from '@nestjs/common';
import { AuthService } from '#app/modules/auth/auth.service';
import { SessionGuard } from './session.guard.js';

@Module({ providers: [AuthService, SessionGuard], exports: [AuthService, SessionGuard] })
export class AuthModule {}
