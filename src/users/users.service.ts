
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

import {
  ResultSetHeader,
  RowDataPacket,
} from 'mysql2/promise';

import * as bcrypt from 'bcryptjs';

export interface UserRecord extends RowDataPacket {
  id: number;
  username: string;
  password: string;
  role: 'admin' | 'customer';
  created_at: Date;
}

export interface SafeUser extends RowDataPacket {
  id: number;
  username: string;
  role: 'admin' | 'customer';
  created_at: Date;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DatabaseService,
  ) {}

  private pool = () => this.db.getPool();

  // CREATE USER
  async createUser(
    username: string,
    password: string,
    role: 'admin' | 'customer' = 'customer',
  ) {
    const hashedPassword = await bcrypt.hash(
      password,
      10,
    );

    try {
      const [result] =
        await this.pool().execute<ResultSetHeader>(
          `INSERT INTO users
           (username, password, role)
           VALUES (?, ?, ?)`,
          [username, hashedPassword, role],
        );

      return {
        id: result.insertId,
        username,
        role,
      };
    } catch (error: any) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ConflictException(
          'Username already exists',
        );
      }

      throw error;
    }
  }

  // FIND USER BY USERNAME
  async findByUsername(
    username: string,
  ): Promise<UserRecord | null> {
    const [rows] =
      await this.pool().execute<UserRecord[]>(
        `SELECT id, username, password, role, created_at
         FROM users
         WHERE username = ?
         LIMIT 1`,
        [username],
      );

    return rows[0] || null;
  }

  // FIND USER BY ID
  async findById(id: number): Promise<SafeUser> {
    const [rows] =
      await this.pool().execute<SafeUser[]>(
        `SELECT id, username, role, created_at
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [id],
      );

    if (!rows.length) {
      throw new NotFoundException('User not found');
    }

    return rows[0];
  }

  // GET ALL USERS
  async findAll(): Promise<SafeUser[]> {
    const [rows] =
      await this.pool().execute<SafeUser[]>(
        `SELECT id, username, role, created_at
         FROM users
         ORDER BY id DESC`,
      );

    return rows;
  }

  // UPDATE USER
  async updateUser(
    id: number,
    data: {
      username?: string;
      password?: string;
      role?: 'admin' | 'customer';
    },
  ) {
    await this.findById(id);

    const fields: string[] = [];
    const values: any[] = [];

    if (data.username !== undefined) {
      fields.push('username = ?');
      values.push(data.username);
    }

    if (data.password !== undefined) {
      const hashedPassword = await bcrypt.hash(
        data.password,
        10,
      );

      fields.push('password = ?');
      values.push(hashedPassword);
    }

    if (data.role !== undefined) {
      fields.push('role = ?');
      values.push(data.role);
    }

    if (fields.length === 0) {
      return this.findById(id);
    }

    values.push(id);

    try {
      await this.pool().execute(
        `UPDATE users
         SET ${fields.join(', ')}
         WHERE id = ?`,
        values,
      );
    } catch (error: any) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ConflictException(
          'Username already exists',
        );
      }

      throw error;
    }

    return this.findById(id);
  }

  // DELETE USER
  async deleteUser(id: number) {
    await this.findById(id);

    await this.pool().execute(
      'DELETE FROM users WHERE id = ?',
      [id],
    );

    return {
      message: 'User deleted successfully',
    };
  }
}
