
import {
  Injectable,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

import { DatabaseService } from '../database/database.service';
import { UsersService } from '../users/users.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly db: DatabaseService,
    private readonly usersService: UsersService,
  ) {}

  async getOverview() {
    const [
      users,
      products,
      categories,
      orders,
      sales,
      pendingOrders,
      lowStock,
      recentOrders,
    ] = await Promise.all([
      this.db.query<any[]>(
        'SELECT COUNT(*) AS total FROM users',
      ),

      this.db.query<any[]>(
        `SELECT COUNT(*) AS total
         FROM products
         WHERE status = 'active'`,
      ),

      this.db.query<any[]>(
        `SELECT COUNT(*) AS total
         FROM categories
         WHERE is_active = 1`,
      ),

      this.db.query<any[]>(
        'SELECT COUNT(*) AS total FROM orders',
      ),

      this.db.query<any[]>(
        `SELECT COALESCE(SUM(total_amount), 0) AS total
         FROM orders
         WHERE order_status IN ('ready', 'completed')`,
      ),

      this.db.query<any[]>(
        `SELECT COUNT(*) AS total
         FROM orders
         WHERE order_status = 'pending'`,
      ),

      this.db.query<any[]>(
        `SELECT id, product_name, stock
         FROM products
         WHERE stock <= 10
         AND status = 'active'
         ORDER BY stock ASC`,
      ),

      this.db.query<any[]>(
        `SELECT o.id, o.user_id, u.username,
         o.total_amount, o.order_status, o.created_at
         FROM orders o
         LEFT JOIN users u ON u.id = o.user_id
         ORDER BY o.id DESC
         LIMIT 8`,
      ),
    ]);

    return {
      statistics: {
        total_users: users[0].total,
        total_products: products[0].total,
        total_categories: categories[0].total,
        total_orders: orders[0].total,
        total_sales: Number(sales[0].total),
        pending_orders: pendingOrders[0].total,
      },

      low_stock_products: lowStock,
      recent_orders: recentOrders,
    };
  }

  async getUsers() {
    return this.usersService.findAll();
  }

  async getUser(id: number) {
    return this.usersService.findById(id);
  }

  async createUser(body: any) {
    if (
      !body.username ||
      !body.password ||
      !['admin', 'customer'].includes(body.role)
    ) {
      throw new BadRequestException(
        'Username, password and valid role are required',
      );
    }

    if (String(body.password).length < 8) {
      throw new BadRequestException(
        'Password must contain at least 8 characters',
      );
    }

    return this.usersService.createUser(
      String(body.username).trim(),
      body.password,
      body.role,
    );
  }

  async updateUser(id: number, body: any) {
    if (
      body.role !== undefined &&
      !['admin', 'customer'].includes(body.role)
    ) {
      throw new BadRequestException(
        'Invalid user role',
      );
    }

    if (
      body.password !== undefined &&
      String(body.password).length < 8
    ) {
      throw new BadRequestException(
        'Password must contain at least 8 characters',
      );
    }

    return this.usersService.updateUser(id, body);
  }

  async deleteUser(id: number) {
    const user = await this.usersService.findById(id);

    if (user.role === 'admin') {
      throw new ForbiddenException(
        'Admin accounts cannot be deleted through this endpoint',
      );
    }

    return this.usersService.deleteUser(id);
  }
}
