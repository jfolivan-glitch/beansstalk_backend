
import { Injectable } from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

@Injectable()
export class DashboardService {
  constructor(private readonly db: DatabaseService) {}

  async getOverview() {
    const [
      products,
      orders,
      users,
      sales,
      recentOrders,
    ] = await Promise.all([
      this.db.query<any[]>(
        `SELECT COUNT(*) AS total
         FROM products
         WHERE status = 'active'`,
      ),

      this.db.query<any[]>(
        `SELECT COUNT(*) AS total
         FROM orders`,
      ),

      this.db.query<any[]>(
        `SELECT COUNT(*) AS total
         FROM users`,
      ),

      this.db.query<any[]>(
        `SELECT COALESCE(SUM(total_amount), 0) AS total
         FROM orders
         WHERE order_status IN ('ready', 'completed')`,
      ),

      this.db.query(
        `SELECT id, user_id, total_amount,
         order_status, created_at
         FROM orders
         ORDER BY id DESC
         LIMIT 8`,
      ),
    ]);

    return {
      total_products: products[0].total,
      total_orders: orders[0].total,
      total_users: users[0].total,
      total_sales: sales[0].total,
      recent_orders: recentOrders,
    };
  }
}
