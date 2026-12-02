import { Module } from '@nestjs/common';
import { AuthModule } from '#app/modules/auth/auth.module';
import { UserDatabase } from '#app/database/user-database';
import { WorkspaceRepository } from './workspace.repository.js';
import { WorkspaceController } from './workspace.controller.js';

@Module({ imports: [AuthModule], providers: [UserDatabase, WorkspaceRepository], controllers: [WorkspaceController] })
export class WorkspaceModule {}
