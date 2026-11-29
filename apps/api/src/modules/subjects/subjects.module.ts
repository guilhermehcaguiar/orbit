import { Module } from '@nestjs/common';
import { AuthModule } from '#app/modules/auth/auth.module';
import { UserDatabase } from '#app/database/user-database';
import { SubjectsRepository } from './subjects.repository.js';
import { SubjectsController } from './subjects.controller.js';

@Module({ imports: [AuthModule], providers: [UserDatabase, SubjectsRepository], controllers: [SubjectsController] })
export class SubjectsModule {}
