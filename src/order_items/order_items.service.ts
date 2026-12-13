
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

@Injectable()
export class OrderItemsService {
  constructor(private readonly db: DatabaseService) {}

  // GET ALL ORDER ITEMS
  async findAll() {
    return this.db.query(
      `SELECT oi.*, p.product_name
       FROM order_items oi
       JOIN products p ON p.id = oi.product_id
       ORDER BY oi.id DESC`,
    );
  }

  // GET ONE ORDER ITEM
  async findOne(id: number) {
    const rows = await this.db.query<any[]>(
      `SELECT oi.*, p.product_name
       FROM order_items oi
       JOIN products p ON p.id = oi.product_id
       WHERE oi.id = ?`,
      [id],
    );

    if (!rows.length) {
      throw new NotFoundException('Order item not found');
    }

    return rows[0];
  }

  // GET ORDER ITEMS BY ORDER ID
  async findByOrder(orderId: number) {
    const order = await this.db.query<any[]>(
      'SELECT id FROM orders WHERE id = ?',
      [orderId],
    );

    if (!order.length) {
      throw new NotFoundException('Order not found');
    }

    return this.db.query(
      `SELECT oi.*, p.product_name
       FROM order_items oi
       JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?
       ORDER BY oi.id`,
      [orderId],
    );
  }
}
