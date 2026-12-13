
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

@Injectable()
export class OrdersService {
  constructor(private readonly db: DatabaseService) {}

  // GET CUSTOMER ID
  private async getCustomerId(user: any): Promise<number> {
    if (user.customerId) {
      return Number(user.customerId);
    }

    if (user.email) {
      const customers = await this.db.query<any[]>(
        `SELECT id
         FROM customers
         WHERE email = ?
         LIMIT 1`,
        [user.email],
      );

      if (customers.length) {
        return Number(customers[0].id);
      }
    }

    throw new NotFoundException(
      'Customer record not found. Please link your account to a customer record.',
    );
  }

  // GET ALL ORDERS
  async findAll(user: any) {
    if (user.role === 'admin') {
      return this.db.query(
        `SELECT *
         FROM orders
         ORDER BY id DESC`,
      );
    }

    const customerId = await this.getCustomerId(user);

    return this.db.query(
      `SELECT *
       FROM orders
       WHERE customerId = ?
       ORDER BY id DESC`,
      [customerId],
    );
  }

  // GET ORDER BY ID
  async findOne(id: number, user: any) {
    const orders = await this.db.query<any[]>(
      `SELECT *
       FROM orders
       WHERE id = ?`,
      [id],
    );

    if (!orders.length) {
      throw new NotFoundException('Order not found');
    }

    const order = orders[0];

    if (user.role !== 'admin') {
      const customerId = await this.getCustomerId(user);

      if (Number(order.customerId) !== customerId) {
        throw new ForbiddenException('Access denied');
      }
    }

    const items = await this.db.query(
      `SELECT
         oi.id,
         oi.quantity,
         oi.unitPrice,
         oi.subtotal,
         oi.orderId,
         oi.productId,
         p.product_name
       FROM order_items oi
       JOIN products p ON p.id = oi.productId
       WHERE oi.orderId = ?`,
      [id],
    );

    return {
      ...order,
      items,
    };
  }

  // CREATE ORDER
  async create(user: any, body: any) {
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new BadRequestException(
        'At least one order item is required',
      );
    }

    const customerId = await this.getCustomerId(user);

    const connection = await this.db.getPool().getConnection();

    try {
      await connection.beginTransaction();

      let total = 0;
      const normalizedItems: any[] = [];

      for (const item of body.items) {
        const quantity = Number(item.quantity);
        const productId = Number(item.productId ?? item.product_id);

        if (
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          !Number.isInteger(productId) ||
          productId < 1
        ) {
          throw new BadRequestException(
            'Invalid product ID or quantity',
          );
        }

        const [products]: any = await connection.execute(
          `SELECT id, product_name, price, stock, status
           FROM products
           WHERE id = ?
           FOR UPDATE`,
          [productId],
        );

        if (
          !products.length ||
          products[0].status !== 'active'
        ) {
          throw new BadRequestException(
            `Product ${productId} is unavailable`,
          );
        }

        if (Number(products[0].stock) < quantity) {
          throw new BadRequestException(
            `Insufficient stock for ${products[0].product_name}`,
          );
        }

        const price = Number(products[0].price);
        const subtotal = Number((price * quantity).toFixed(2));

        total += subtotal;

        normalizedItems.push({
          productId,
          quantity,
          unitPrice: price,
          subtotal,
        });
      }

      const [order]: any = await connection.execute(
        `INSERT INTO orders
         (totalAmount, status, customerId)
         VALUES (?, 'pending', ?)`,
        [Number(total.toFixed(2)), customerId],
      );

      for (const item of normalizedItems) {
        await connection.execute(
          `INSERT INTO order_items
           (quantity, unitPrice, subtotal, orderId, productId)
           VALUES (?, ?, ?, ?, ?)`,
          [
            item.quantity,
            item.unitPrice,
            item.subtotal,
            order.insertId,
            item.productId,
          ],
        );

        await connection.execute(
          `UPDATE products
           SET stock = stock - ?
           WHERE id = ?`,
          [item.quantity, item.productId],
        );
      }

      await connection.commit();

      return {
        message: 'Order placed successfully',
        orderId: order.insertId,
        customerId,
        totalAmount: Number(total.toFixed(2)),
        status: 'pending',
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // UPDATE ORDER STATUS
  async updateStatus(id: number, body: any) {
    const allowedStatuses = [
      'pending',
      'confirmed',
      'preparing',
      'ready',
      'completed',
      'cancelled',
    ];

    if (!allowedStatuses.includes(body.status)) {
      throw new BadRequestException(
        'Invalid order status',
      );
    }

    const connection = await this.db.getPool().getConnection();

    try {
      await connection.beginTransaction();

      const [orders]: any = await connection.execute(
        `SELECT id, status
         FROM orders
         WHERE id = ?
         FOR UPDATE`,
        [id],
      );

      if (!orders.length) {
        throw new NotFoundException('Order not found');
      }

      const previousStatus = orders[0].status;

      if (
        previousStatus === 'cancelled' &&
        body.status !== 'cancelled'
      ) {
        throw new BadRequestException(
          'A cancelled order cannot be reopened',
        );
      }

      if (
        body.status === 'cancelled' &&
        previousStatus !== 'cancelled'
      ) {
        const [items]: any = await connection.execute(
          `SELECT productId, quantity
           FROM order_items
           WHERE orderId = ?`,
          [id],
        );

        for (const item of items) {
          await connection.execute(
            `UPDATE products
             SET stock = stock + ?
             WHERE id = ?`,
            [item.quantity, item.productId],
          );
        }
      }

      await connection.execute(
        `UPDATE orders
         SET status = ?
         WHERE id = ?`,
        [body.status, id],
      );

      await connection.commit();

      return {
        message: 'Order status updated successfully',
        orderId: id,
        status: body.status,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}
