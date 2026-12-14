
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
    try {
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
        // TOTAL USERS
        this.db.query<any[]>(
          `SELECT COUNT(*) AS total FROM users`,
        ),

        // ACTIVE PRODUCTS
        this.db.query<any[]>(
          `SELECT COUNT(*) AS total
           FROM products
           WHERE status = 'active'`,
        ),

        // ACTIVE CATEGORIES
        this.db.query<any[]>(
          `SELECT COUNT(*) AS total
           FROM categories
           WHERE is_active = 1`,
        ),

        // TOTAL ORDERS
        this.db.query<any[]>(
          `SELECT COUNT(*) AS total FROM orders`,
        ),

        // TOTAL SALES
        this.db.query<any[]>(
          `SELECT COALESCE(SUM(totalAmount), 0) AS total
           FROM orders
           WHERE status IN ('ready', 'completed')`,
        ),

        // PENDING ORDERS
        this.db.query<any[]>(
          `SELECT COUNT(*) AS total
           FROM orders
           WHERE status = 'pending'`,
        ),

        // LOW STOCK PRODUCTS
        this.db.query<any[]>(
          `SELECT
             id,
             product_name,
             stock,
             price,
             image_url
           FROM products
           WHERE stock <= 10
           AND status = 'active'
           ORDER BY stock ASC`,
        ),

        // RECENT ORDERS
        this.db.query<any[]>(
          `SELECT
             o.id,
             o.customerId,
             c.name AS customer_name,
             c.email AS customer_email,
             c.phone AS customer_phone,
             o.totalAmount,
             o.status,
             o.createdAt
           FROM orders o
           LEFT JOIN customers c
             ON c.id = o.customerId
           ORDER BY o.createdAt DESC
           LIMIT 8`,
        ),
      ]);

      return {
        statistics: {
          total_users: Number(users[0].total),
          total_products: Number(products[0].total),
          total_categories: Number(categories[0].total),
          total_orders: Number(orders[0].total),
          total_sales: Number(sales[0].total),
          pending_orders: Number(pendingOrders[0].total),
        },

        low_stock_products: lowStock,

        recent_orders: recentOrders,
      };
    } catch (error) {
      console.error(
        'ADMIN OVERVIEW DATABASE ERROR:',
        error,
      );

      throw error;
    }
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
