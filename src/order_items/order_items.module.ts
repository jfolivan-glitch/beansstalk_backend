
import { Module } from '@nestjs/common';

import { OrderItemsController } from './order_items.controller';
import { OrderItemsService } from './order_items.service';

import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { AdminGuard } from '../admin/admin.guard';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [OrderItemsController],
  providers: [OrderItemsService, AdminGuard],
  exports: [OrderItemsService],
})
export class OrderItemsModule {}
