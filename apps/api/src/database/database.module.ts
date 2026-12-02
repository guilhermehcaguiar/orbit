import { Module, Global } from '@nestjs/common';
import { DatabaseService } from './database.service.js';

@Global()
@Module({
  providers: [
    DatabaseService,
    {
      provide: 'DATABASE',
      useFactory: (databaseService: DatabaseService) => databaseService.getDatabase(),
      inject: [DatabaseService],
    },
  ],
  exports: [DatabaseService, 'DATABASE'],
})
export class DatabaseModule {}
