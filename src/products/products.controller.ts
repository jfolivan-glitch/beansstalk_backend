
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { ProductsService } from './products.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../admin/admin.guard';

@Controller('products')
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  // GET ALL PRODUCTS
  @Get()
  findAll() {
    return this.service.findAll();
  }

  // GET ACTIVE PRODUCTS
  @Get('active')
  findActive() {
    return this.service.findActive();
  }

  // GET PRODUCT BY ID
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  // CREATE PRODUCT
  @Post()
  @UseGuards(JwtAuthGuard, AdminGuard)
  create(@Body() body: any) {
    return this.service.create(body);
  }

  // UPDATE PRODUCT
  @Put(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
  ) {
    return this.service.update(id, body);
  }

  // SOFT DELETE PRODUCT
  @Delete(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }

  // RESTORE PRODUCT
  @Put(':id/restore')
  @UseGuards(JwtAuthGuard, AdminGuard)
  restore(@Param('id', ParseIntPipe) id: number) {
    return this.service.restore(id);
  }
}
