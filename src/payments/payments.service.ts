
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

  // GET ALL PAYMENTS
  async findAll(user: any) {
    if (user.role === 'admin') {
      return this.db.query(
        `SELECT
           p.*,
           o.customerId,
           o.totalAmount,
           o.status AS orderStatus
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         ORDER BY p.id DESC`,
      );
    }

    const customerId = await this.getCustomerId(user);

    return this.db.query(
      `SELECT
         p.*,
         o.customerId,
         o.totalAmount,
         o.status AS orderStatus
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE o.customerId = ?
       ORDER BY p.id DESC`,
      [customerId],
    );
  }

  // GET PAYMENT BY ID
  async findOne(id: number, user: any) {
    const result = await this.db.query<any[]>(
      `SELECT
         p.*,
         o.customerId,
         o.totalAmount,
         o.status AS orderStatus
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE p.id = ?`,
      [id],
    );

    if (!result.length) {
      throw new NotFoundException('Payment not found');
    }

    const payment = result[0];

    if (user.role !== 'admin') {
      const customerId = await this.getCustomerId(user);

      if (Number(payment.customerId) !== customerId) {
        throw new ForbiddenException('Access denied');
      }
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
      `SELECT *
       FROM orders
       WHERE id = ?`,
      [orderId],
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

    if (order.status === 'cancelled') {
      throw new BadRequestException(
        'Cannot pay for a cancelled order',
      );
    }

    const amount = Number(
      body.amount ?? order.totalAmount,
    );

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount !== Number(order.totalAmount)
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
      `SELECT id
       FROM payments
       WHERE order_id = ?`,
      [orderId],
    );

    if (existing.length) {
      throw new BadRequestException(
        'A payment already exists for this order',
      );
    }

    const result: any = await this.db.query(
      `INSERT INTO payments
       (
         order_id,
         payment_method,
         amount,
         payment_status,
         transaction_reference
       )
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
      paymentId: result.insertId,
      orderId,
      amount,
      payment_method: method,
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

    const existing = await this.db.query<any[]>(
      `SELECT id
       FROM payments
       WHERE id = ?`,
      [id],
    );

    if (!existing.length) {
      throw new NotFoundException('Payment not found');
    }

    await this.db.query(
      `UPDATE payments
       SET payment_status = ?,
           paid_at = CASE
             WHEN ? = 'paid' THEN CURRENT_TIMESTAMP
             ELSE paid_at
           END
       WHERE id = ?`,
      [body.payment_status, body.payment_status, id],
    );

    return {
      message: 'Payment status updated successfully',
      paymentId: id,
      payment_status: body.payment_status,
    };
  }

  // DELETE PAYMENT
  async remove(id: number) {
    const existing = await this.db.query<any[]>(
      `SELECT id
       FROM payments
       WHERE id = ?`,
      [id],
    );

    if (!existing.length) {
      throw new NotFoundException('Payment not found');
    }

    await this.db.query(
      `DELETE FROM payments
       WHERE id = ?`,
      [id],
    );

    return {
      message: 'Payment deleted successfully',
      paymentId: id,
    };
  }
}
