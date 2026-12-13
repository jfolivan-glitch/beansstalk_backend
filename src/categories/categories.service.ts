
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class CategoriesService {
  constructor(private readonly db: DatabaseService) {}

  async findAll() {
    return this.db.query(
      'SELECT * FROM categories ORDER BY id DESC',
    );
  }

  async findOne(id: number) {
    const rows = await this.db.query<any[]>(
      'SELECT * FROM categories WHERE id = ?',
      [id],
    );

    if (!rows.length) {
      throw new NotFoundException('Category not found');
    }

    return rows[0];
  }

  async create(body: any) {
    const name = String(body.name ?? '').trim();

    if (!name) {
      throw new BadRequestException('Category name is required');
    }

    try {
      const result: any = await this.db.query(
        `INSERT INTO categories
         (name, description, is_active)
         VALUES (?, ?, ?)`,
        [
          name,
          body.description ?? null,
          body.is_active === false || body.is_active === 0 ? 0 : 1,
        ],
      );

      return {
        message: 'Category created successfully',
        category: await this.findOne(result.insertId),
      };
    } catch (error: any) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Category already exists');
      }
      throw error;
    }
  }

  async update(id: number, body: any) {
    await this.findOne(id);

    const name = String(body.name ?? '').trim();

    if (!name) {
      throw new BadRequestException('Category name is required');
    }

    const isActive =
      body.is_active === undefined
        ? 1
        : body.is_active === true || body.is_active === 1
          ? 1
          : body.is_active === false || body.is_active === 0
            ? 0
            : null;

    if (isActive === null) {
      throw new BadRequestException('Invalid is_active value');
    }

    try {
      await this.db.query(
        `UPDATE categories
         SET name = ?, description = ?, is_active = ?
         WHERE id = ?`,
        [
          name,
          body.description ?? null,
          isActive,
          id,
        ],
      );
    } catch (error: any) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Category name already exists');
      }
      throw error;
    }

    return {
      message: 'Category updated successfully',
      category: await this.findOne(id),
    };
  }

  async remove(id: number) {
    await this.findOne(id);

    try {
      await this.db.query(
        'DELETE FROM categories WHERE id = ?',
        [id],
      );
    } catch (error: any) {
      if (error.code === 'ER_ROW_IS_REFERENCED_2') {
        throw new ConflictException(
          'Category is being used by products. Reassign those products first.',
        );
      }
      throw error;
    }

    return { message: 'Category deleted successfully' };
  }
}
