
import {
  Controller, Get, Query, UseGuards,
} from '@nestjs/common';
import { SalesService } from './sales.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../admin/admin.guard';

@Controller('sales')
@UseGuards(JwtAuthGuard, AdminGuard)
export class SalesController {
  constructor(private readonly service: SalesService) {}

  @Get()
  summary(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.summary(from, to);
  }

  @Get('totals')
  totals() {
    return this.service.totals();
  }
}
