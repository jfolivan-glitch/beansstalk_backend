
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

@Injectable()
export class PaymentsService {
  constructor(private readonly db: DatabaseService) {}

  // GET ALL PAYMENTS
  async findAll(user: any) {
    if (user.role === 'admin') {
      return this.db.query(
        `SELECT p.*, o.user_id
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         ORDER BY p.id DESC`,
      );
    }

    return this.db.query(
      `SELECT p.*
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE o.user_id = ?
       ORDER BY p.id DESC`,
      [user.id],
    );
  }

  // GET PAYMENT BY ID
  async findOne(id: number, user: any) {
    const result = await this.db.query<any[]>(
      `SELECT p.*, o.user_id, o.total_amount
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE p.id = ?`,
      [id],
    );

    if (!result.length) {
      throw new NotFoundException('Payment not found');
    }

    const payment = result[0];

    if (
      user.role !== 'admin' &&
      Number(payment.user_id) !== Number(user.id)
    ) {
      throw new ForbiddenException('Access denied');
    }

    return payment;
  }

  // CREATE PAYMENT
  async create(user: any, body: any) {
    const orderId = Number(body.order_id);

    if (!Number.isInteger(orderId) || orderId < 1) {
      throw new BadRequestException('Invalid order_id');
    }

    const orders = await this.db.query<any[]>(
      'SELECT * FROM orders WHERE id = ?',
      [orderId],
    );

    if (!orders.length) {
      throw new NotFoundException('Order not found');
    }

    const order = orders[0];

    if (
      user.role !== 'admin' &&
      Number(order.user_id) !== Number(user.id)
    ) {
      throw new ForbiddenException('Access denied');
    }

    if (order.order_status === 'cancelled') {
      throw new BadRequestException(
        'Cannot pay for a cancelled order',
      );
    }

    const amount = Number(
      body.amount ?? order.total_amount,
    );

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount !== Number(order.total_amount)
    ) {
      throw new BadRequestException(
        'Payment amount must match order total',
      );
    }

    const method = String(
      body.payment_method ?? '',
    ).toLowerCase();

    const allowedMethods = [
      'cash',
      'gcash',
      'card',
      'bank_transfer',
    ];

    if (!allowedMethods.includes(method)) {
      throw new BadRequestException(
        'Unsupported payment method',
      );
    }

    const existing = await this.db.query<any[]>(
      `SELECT id FROM payments
       WHERE order_id = ?
       AND payment_status IN ('pending', 'paid')`,
      [orderId],
    );

    if (existing.length) {
      throw new BadRequestException(
        'A payment already exists for this order',
      );
    }

    const result: any = await this.db.query(
      `INSERT INTO payments
       (order_id, payment_method, amount,
        payment_status, transaction_reference)
       VALUES (?, ?, ?, 'pending', ?)`,
      [
        orderId,
        method,
        amount,
        body.transaction_reference ?? null,
      ],
    );

    return {
      message: 'Payment created successfully',
      payment_id: result.insertId,
      payment_status: 'pending',
    };
  }

  // UPDATE PAYMENT STATUS
  async updateStatus(id: number, body: any) {
    const allowedStatuses = [
      'pending',
      'paid',
      'failed',
      'refunded',
    ];

    if (!allowedStatuses.includes(body.payment_status)) {
      throw new BadRequestException(
        'Invalid payment status',
      );
    }

    await this.findOne(id, {
      id: 0,
      role: 'admin',
    });

    await this.db.query(
      `UPDATE payments
       SET payment_status = ?,
       paid_at = IF(? = 'paid', CURRENT_TIMESTAMP, paid_at)
       WHERE id = ?`,
      [
        body.payment_status,
        body.payment_status,
        id,
      ],
    );

    return {
      message: 'Payment status updated successfully',
      payment: await this.findOne(id, {
        id: 0,
        role: 'admin',
      }),
    };
  }

  // DELETE PAYMENT
  async remove(id: number) {
    const rows = await this.db.query<any[]>(
      `SELECT id, payment_status
       FROM payments
       WHERE id = ?`,
      [id],
    );

    if (!rows.length) {
      throw new NotFoundException('Payment not found');
    }

    if (rows[0].payment_status === 'paid') {
      throw new BadRequestException(
        'Paid payments cannot be deleted',
      );
    }

    await this.db.query(
      'DELETE FROM payments WHERE id = ?',
      [id],
    );

    return {
      message: 'Payment deleted successfully',
    };
  }
}
