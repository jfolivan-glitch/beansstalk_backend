
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class InventoryService {
  constructor(private readonly db: DatabaseService) {}

  async findAll() {
    return this.db.query(
      `SELECT i.*, p.product_name, p.stock AS current_stock
       FROM inventory i
       JOIN products p ON p.id = i.product_id
       ORDER BY i.id DESC`,
    );
  }

  async findOne(id: number) {
    const rows = await this.db.query<any[]>(
      'SELECT * FROM inventory WHERE id = ?',
      [id],
    );

    if (!rows.length) {
      throw new NotFoundException('Inventory record not found');
    }

    return rows[0];
  }

  async findByProduct(id: number) {
    const products = await this.db.query<any[]>(
      'SELECT id, product_name, stock FROM products WHERE id = ?',
      [id],
    );

    if (!products.length) {
      throw new NotFoundException('Product not found');
    }

    return {
      product: products[0],
      movements: await this.db.query(
        'SELECT * FROM inventory WHERE product_id = ? ORDER BY id DESC',
        [id],
      ),
    };
  }

  async adjust(body: any, user: any) {
    const productId = Number(body.product_id);
    const change = Number(body.quantity_change);

    if (
      !Number.isInteger(productId) || productId < 1 ||
      !Number.isInteger(change) || change === 0
    ) {
      throw new BadRequestException(
        'Valid product_id and non-zero quantity_change are required',
      );
    }

    const connection = await this.db.getPool().getConnection();

    try {
      await connection.beginTransaction();

      const [products]: any = await connection.execute(
        'SELECT id, stock FROM products WHERE id = ? FOR UPDATE',
        [productId],
      );

      if (!products.length) {
        throw new NotFoundException('Product not found');
      }

      if (Number(products[0].stock) + change < 0) {
        throw new BadRequestException('Insufficient stock');
      }

      await connection.execute(
        'UPDATE products SET stock = stock + ? WHERE id = ?',
        [change, productId],
      );

      const [result]: any = await connection.execute(
        `INSERT INTO inventory
         (product_id, quantity_change, movement_type,
          reference_type, reference_id, notes, created_by)
         VALUES (?, ?, 'adjustment', 'manual', NULL, ?, ?)`,
        [productId, change, body.notes ?? null, user.id],
      );

      await connection.commit();

      return {
        message: 'Inventory adjusted successfully',
        movement_id: result.insertId,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async update(id: number, body: any, user: any) {
    const connection = await this.db.getPool().getConnection();

    try {
      await connection.beginTransaction();

      const [movements]: any = await connection.execute(
        `SELECT * FROM inventory WHERE id = ? FOR UPDATE`,
        [id],
      );

      if (!movements.length) {
        throw new NotFoundException('Inventory record not found');
      }

      const movement = movements[0];

      if (movement.movement_type !== 'adjustment' ||
          movement.reference_type !== 'manual') {
        throw new BadRequestException(
          'Only manual adjustments can be edited',
        );
      }

      const newChange = Number(body.quantity_change);
      const oldChange = Number(movement.quantity_change);

      if (!Number.isInteger(newChange) || newChange === 0) {
        throw new BadRequestException('Invalid quantity_change');
      }

      const difference = newChange - oldChange;

      const [products]: any = await connection.execute(
        'SELECT stock FROM products WHERE id = ? FOR UPDATE',
        [movement.product_id],
      );

      if (!products.length) {
        throw new NotFoundException('Product not found');
      }

      if (Number(products[0].stock) + difference < 0) {
        throw new BadRequestException('Insufficient stock');
      }

      await connection.execute(
        'UPDATE products SET stock = stock + ? WHERE id = ?',
        [difference, movement.product_id],
      );

      await connection.execute(
        `UPDATE inventory
         SET quantity_change = ?, notes = ?
         WHERE id = ?`,
        [newChange, body.notes ?? null, id],
      );

      await connection.commit();

      return {
        message: 'Inventory movement updated successfully',
        inventory: await this.findOne(id),
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async remove(id: number) {
    const connection = await this.db.getPool().getConnection();

    try {
      await connection.beginTransaction();

      const [rows]: any = await connection.execute(
        'SELECT * FROM inventory WHERE id = ? FOR UPDATE',
        [id],
      );

      if (!rows.length) {
        throw new NotFoundException('Inventory record not found');
      }

      const movement = rows[0];

      if (
        movement.movement_type !== 'adjustment' ||
        movement.reference_type !== 'manual'
      ) {
        throw new ConflictException(
          'Historical order inventory movements cannot be deleted',
        );
      }

      const [products]: any = await connection.execute(
        'SELECT stock FROM products WHERE id = ? FOR UPDATE',
        [movement.product_id],
      );

      if (!products.length) {
        throw new NotFoundException('Product not found');
      }

      const restoredStock =
        Number(products[0].stock) - Number(movement.quantity_change);

      if (restoredStock < 0) {
        throw new ConflictException(
          'Cannot reverse this movement because the stock would become negative',
        );
      }

      await connection.execute(
        'UPDATE products SET stock = ? WHERE id = ?',
        [restoredStock, movement.product_id],
      );

      await connection.execute(
        'DELETE FROM inventory WHERE id = ?',
        [id],
      );

      await connection.commit();

      return { message: 'Inventory movement deleted and stock reversed' };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}
