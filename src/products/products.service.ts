
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

@Injectable()
export class ProductsService {
  constructor(private readonly db: DatabaseService) {}

  // GET ALL PRODUCTS
  async findAll() {
    return this.db.query(
      `SELECT
        p.id,
        p.product_name,
        p.description,
        p.price,
        p.category_id,
        p.image_url,
        p.stock,
        p.status,
        p.createdAt,
        p.updatedAt,
        c.name AS category_name
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      ORDER BY p.id DESC`,
    );
  }

  // GET ACTIVE PRODUCTS ONLY
  async findActive() {
    return this.db.query(
      `SELECT
        p.id,
        p.product_name,
        p.description,
        p.price,
        p.category_id,
        p.image_url,
        p.stock,
        p.status,
        p.createdAt,
        p.updatedAt,
        c.name AS category_name
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE LOWER(p.status) = 'active'
      ORDER BY p.id DESC`,
    );
  }

  // GET PRODUCT BY ID
  async findOne(id: number) {
    const rows = await this.db.query<any[]>(
      `SELECT
        p.id,
        p.product_name,
        p.description,
        p.price,
        p.category_id,
        p.image_url,
        p.stock,
        p.status,
        p.createdAt,
        p.updatedAt,
        c.name AS category_name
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

  // VALIDATE CATEGORY
  private async validateCategory(categoryId: any) {
    if (
      categoryId === null ||
      categoryId === undefined ||
      categoryId === ''
    ) {
      return null;
    }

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

    return id;
  }

  // VALIDATE PRODUCT DATA
  private validateProduct(body: any) {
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

    const status = String(body.status ?? 'active').toLowerCase();

    if (!['active', 'inactive'].includes(status)) {
      throw new BadRequestException('Invalid product status');
    }

    return {
      product_name: name,
      description: body.description ?? null,
      price,
      category_id: body.category_id ?? null,
      image_url: body.image_url ?? null,
      stock,
      status,
    };
  }

  // CREATE PRODUCT
  async create(body: any) {
    const product = this.validateProduct(body);

    product.category_id = await this.validateCategory(
      product.category_id,
    );

    const result: any = await this.db.query(
      `INSERT INTO products (
        product_name,
        description,
        price,
        category_id,
        image_url,
        stock,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        product.product_name,
        product.description,
        product.price,
        product.category_id,
        product.image_url,
        product.stock,
        product.status,
      ],
    );

    return {
      message: 'Product created successfully',
      product: await this.findOne(result.insertId),
    };
  }

  // UPDATE PRODUCT
  async update(id: number, body: any) {
    await this.findOne(id);

    const product = this.validateProduct(body);

    product.category_id = await this.validateCategory(
      product.category_id,
    );

    await this.db.query(
      `UPDATE products SET
        product_name = ?,
        description = ?,
        price = ?,
        category_id = ?,
        image_url = ?,
        stock = ?,
        status = ?
      WHERE id = ?`,
      [
        product.product_name,
        product.description,
        product.price,
        product.category_id,
        product.image_url,
        product.stock,
        product.status,
        id,
      ],
    );

    return {
      message: 'Product updated successfully',
      product: await this.findOne(id),
    };
  }

  // SOFT DELETE PRODUCT
  async remove(id: number) {
    const product = await this.findOne(id);

    if (String(product.status).toLowerCase() === 'inactive') {
      throw new BadRequestException(
        'Product is already inactive',
      );
    }

    await this.db.query(
      `UPDATE products
       SET status = 'inactive'
       WHERE id = ?`,
      [id],
    );

    return {
      message: 'Product deactivated successfully',
      productId: id,
    };
  }

  // RESTORE PRODUCT
  async restore(id: number) {
    const product = await this.findOne(id);

    if (String(product.status).toLowerCase() === 'active') {
      throw new BadRequestException(
        'Product is already active',
      );
    }

    await this.db.query(
      `UPDATE products
       SET status = 'active'
       WHERE id = ?`,
      [id],
    );

    return {
      message: 'Product restored successfully',
      product: await this.findOne(id),
    };
  }
}
