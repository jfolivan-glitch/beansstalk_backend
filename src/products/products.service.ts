
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class ProductsService {
  constructor(private readonly db: DatabaseService) {}

  async findAll() {
    return this.db.query(
      `SELECT p.*, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ORDER BY p.id DESC`,
    );
  }

  async findOne(id: number) {
    const rows = await this.db.query<any[]>(
      `SELECT p.*, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = ?`,
      [id],
    );

    if (!rows.length) {
      throw new NotFoundException('Product not found');
    }

    return rows[0];
  }

  private async validateCategory(categoryId: any) {
    if (categoryId === null || categoryId === undefined) return;

    const id = Number(categoryId);
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('Invalid category_id');
    }

    const rows = await this.db.query<any[]>(
      'SELECT id FROM categories WHERE id = ?',
      [id],
    );

    if (!rows.length) {
      throw new BadRequestException('Category does not exist');
    }
  }

  async create(body: any) {
    const name = String(body.product_name ?? '').trim();
    const price = Number(body.price);
    const stock = Number(body.stock ?? 0);

    if (!name) {
      throw new BadRequestException('product_name is required');
    }

    if (!Number.isFinite(price) || price < 0) {
      throw new BadRequestException('Invalid price');
    }

    if (!Number.isInteger(stock) || stock < 0) {
      throw new BadRequestException('Invalid stock');
    }

    await this.validateCategory(body.category_id);

    const status = body.status ?? 'active';

    if (!['active', 'inactive'].includes(status)) {
      throw new BadRequestException('Invalid product status');
    }

    const result: any = await this.db.query(
      `INSERT INTO products
       (category_id, product_name, description, price,
        image_url, stock, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        body.category_id ?? null,
        name,
        body.description ?? null,
        price,
        body.image_url ?? null,
        stock,
        status,
      ],
    );

    return {
      message: 'Product created successfully',
      product: await this.findOne(result.insertId),
    };
  }

  async update(id: number, body: any) {
    const old = await this.findOne(id);

    const name = String(body.product_name ?? '').trim();
    const price = Number(body.price);
    const stock = Number(body.stock);

    if (!name) {
      throw new BadRequestException('product_name is required');
    }

    if (!Number.isFinite(price) || price < 0) {
      throw new BadRequestException('Invalid price');
    }

    if (!Number.isInteger(stock) || stock < 0) {
      throw new BadRequestException('Invalid stock');
    }

    await this.validateCategory(body.category_id);

    const status = body.status ?? 'active';

    if (!['active', 'inactive'].includes(status)) {
      throw new BadRequestException('Invalid product status');
    }

    await this.db.query(
      `UPDATE products SET
       category_id = ?,
       product_name = ?,
       description = ?,
       price = ?,
       image_url = ?,
       stock = ?,
       status = ?
       WHERE id = ?`,
      [
        body.category_id ?? null,
        name,
        body.description ?? null,
        price,
        body.image_url ?? null,
        stock,
        status,
        id,
      ],
    );

    return {
      message: 'Product updated successfully',
      previous_stock: old.stock,
      product: await this.findOne(id),
    };
  }

  async remove(id: number) {
    await this.findOne(id);

    try {
      await this.db.query(
        `UPDATE products SET status = 'inactive' WHERE id = ?`,
        [id],
      );
    } catch (error: any) {
      if (error.code === 'ER_ROW_IS_REFERENCED_2') {
        throw new ConflictException('Product has existing transactions');
      }
      throw error;
    }

    return { message: 'Product archived successfully' };
  }
}
