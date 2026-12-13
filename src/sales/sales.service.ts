
import { Injectable } from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

@Injectable()
export class SalesService {
  constructor(private readonly db: DatabaseService) {}

  async summary(from?: string, to?: string) {
    const conditions = [
      "o.order_status IN ('completed', 'ready')",
    ];

    const params: any[] = [];

    if (from) {
      conditions.push('DATE(o.created_at) >= ?');
      params.push(from);
    }

    if (to) {
      conditions.push('DATE(o.created_at) <= ?');
      params.push(to);
    }

    return this.db.query(
      `SELECT
        DATE(o.created_at) AS sale_date,
        COUNT(DISTINCT o.id) AS total_orders,
        SUM(o.total_amount) AS total_sales
       FROM orders o
       WHERE ${conditions.join(' AND ')}
       GROUP BY DATE(o.created_at)
       ORDER BY sale_date DESC`,
      params,
    );
  }

  async totals() {
    const result = await this.db.query<any[]>(
      `SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(total_amount), 0) AS total_sales
       FROM orders
       WHERE order_status IN ('completed', 'ready')`,
    );

    return result[0];
  }
}
