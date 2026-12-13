
import { Module } from '@nestjs/common';

import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminGuard } from './admin.guard';

import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    UsersModule,
  ],

  controllers: [AdminController],

  providers: [
    AdminService,
    AdminGuard,
  ],

  exports: [
    AdminService,
    AdminGuard,
  ],
})
export class AdminModule {}
