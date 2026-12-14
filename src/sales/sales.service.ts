
import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class SalesService {
  constructor(private readonly db: DatabaseService) {}

  async summary(from?: string, to?: string) {
    const conditions = [
      "o.status IN ('completed', 'ready')",
    ];

    const params: any[] = [];

    if (from) {
      conditions.push('DATE(o.createdAt) >= ?');
      params.push(from);
    }

    if (to) {
      conditions.push('DATE(o.createdAt) <= ?');
      params.push(to);
    }

    return this.db.query(
      `SELECT
        DATE(o.createdAt) AS sale_date,
        COUNT(DISTINCT o.id) AS total_orders,
        COALESCE(SUM(o.totalAmount), 0) AS total_sales
       FROM orders o
       WHERE ${conditions.join(' AND ')}
       GROUP BY DATE(o.createdAt)
       ORDER BY sale_date DESC`,
      params,
    );
  }

  async totals() {
    const result = await this.db.query<any[]>(
      `SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(totalAmount), 0) AS total_sales
       FROM orders
       WHERE status IN ('completed', 'ready')`,
    );

    return result[0] || {
      total_orders: 0,
      total_sales: 0,
    };
  }
}
