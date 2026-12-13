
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

  async findAll(user: any) {
    if (user.role === 'admin') {
      return this.db.query(
        `SELECT o.*, u.username, u.full_name
         FROM orders o
         JOIN users u ON u.id = o.user_id
         ORDER BY o.id DESC`,
      );
    }

    return this.db.query(
      'SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC',
      [user.id],
    );
  }

  async findOne(id: number, user: any) {
    const result = await this.db.query<any[]>(
      'SELECT * FROM orders WHERE id = ?',
      [id],
    );

    if (!result.length) {
      throw new NotFoundException('Order not found');
    }

    const order = result[0];

    if (
      user.role !== 'admin' &&
      Number(order.user_id) !== Number(user.id)
    ) {
      throw new ForbiddenException('Access denied');
    }

    const items = await this.db.query(
      `SELECT oi.*, p.product_name
       FROM order_items oi
       JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?`,
      [id],
    );

    return {
      ...order,
      items,
    };
  }

  async create(user: any, body: any) {
    const allowedTypes = [
      'dine_in',
      'takeaway',
      'delivery',
    ];

    if (
      body.order_type !== undefined &&
      !allowedTypes.includes(body.order_type)
    ) {
      throw new BadRequestException('Invalid order_type');
    }

    if (
      !Array.isArray(body.items) ||
      body.items.length === 0
    ) {
      throw new BadRequestException(
        'At least one order item is required',
      );
    }

    const connection = await this.db.getPool().getConnection();

    try {
      await connection.beginTransaction();

      let total = 0;
      const normalizedItems: any[] = [];

      for (const item of body.items) {
        const quantity = Number(item.quantity);
        const productId = Number(item.product_id);

        if (
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          !Number.isInteger(productId) ||
          productId < 1
        ) {
          throw new BadRequestException(
            'Invalid product_id or item quantity',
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
        const subtotal = price * quantity;

        total += subtotal;

        normalizedItems.push({
          product_id: productId,
          quantity,
          unit_price: price,
          subtotal,
        });
      }

      const [order]: any = await connection.execute(
        `INSERT INTO orders
        (user_id, total_amount, order_status, order_type, notes)
        VALUES (?, ?, 'pending', ?, ?)`,
        [
          user.id,
          total,
          body.order_type ?? 'takeaway',
          body.notes ?? null,
        ],
      );

      for (const item of normalizedItems) {
        await connection.execute(
          `INSERT INTO order_items
          (order_id, product_id, quantity, unit_price, subtotal)
          VALUES (?, ?, ?, ?, ?)`,
          [
            order.insertId,
            item.product_id,
            item.quantity,
            item.unit_price,
            item.subtotal,
          ],
        );

        await connection.execute(
          `UPDATE products
           SET stock = stock - ?
           WHERE id = ?`,
          [item.quantity, item.product_id],
        );

        await connection.execute(
          `INSERT INTO inventory
          (product_id, quantity_change, movement_type,
           reference_type, reference_id, notes)
          VALUES (?, ?, 'sale', 'order', ?, ?)`,
          [
            item.product_id,
            -item.quantity,
            order.insertId,
            'Order sale',
          ],
        );
      }

      await connection.commit();

      return {
        message: 'Order placed successfully',
        order_id: order.insertId,
        total_amount: Number(total.toFixed(2)),
        order_status: 'pending',
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async updateStatus(id: number, body: any) {
    const allowedStatuses = [
      'pending',
      'confirmed',
      'preparing',
      'ready',
      'completed',
      'cancelled',
    ];

    if (!allowedStatuses.includes(body.order_status)) {
      throw new BadRequestException(
        'Invalid order status',
      );
    }

    const connection = await this.db.getPool().getConnection();

    try {
      await connection.beginTransaction();

      const [orders]: any = await connection.execute(
        `SELECT id, order_status
         FROM orders
         WHERE id = ?
         FOR UPDATE`,
        [id],
      );

      if (!orders.length) {
        throw new NotFoundException('Order not found');
      }

      const previousStatus = orders[0].order_status;

      if (
        previousStatus === 'cancelled' &&
        body.order_status !== 'cancelled'
      ) {
        throw new BadRequestException(
          'A cancelled order cannot be reopened',
        );
      }

      if (
        body.order_status === 'cancelled' &&
        previousStatus !== 'cancelled'
      ) {
        const [items]: any = await connection.execute(
          `SELECT product_id, quantity
           FROM order_items
           WHERE order_id = ?`,
          [id],
        );

        for (const item of items) {
          await connection.execute(
            `UPDATE products
             SET stock = stock + ?
             WHERE id = ?`,
            [item.quantity, item.product_id],
          );

          await connection.execute(
            `INSERT INTO inventory
            (product_id, quantity_change, movement_type,
             reference_type, reference_id, notes)
            VALUES (?, ?, 'adjustment', 'order', ?, ?)`,
            [
              item.product_id,
              item.quantity,
              id,
              'Cancelled order stock return',
            ],
          );
        }
      }

      await connection.execute(
        `UPDATE orders
         SET order_status = ?
         WHERE id = ?`,
        [body.order_status, id],
      );

      await connection.commit();

      return {
        message: 'Order status updated successfully',
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}
