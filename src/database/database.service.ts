
import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import mysql, { Pool } from 'mysql2/promise';

@Injectable()
export class DatabaseService
  implements OnModuleInit, OnModuleDestroy {

  private readonly logger = new Logger(DatabaseService.name);

  private readonly pool: Pool;

  constructor(private readonly config: ConfigService) {
    this.pool = mysql.createPool({
      host: this.config.get<string>('DB_HOST', 'localhost'),

      port: Number(this.config.get<string>('DB_PORT', '3306')),

      user: this.config.get<string>('DB_USER', 'root'),

      password: this.config.get<string>('DB_PASSWORD', ''),

      database: this.config.get<string>('DB_NAME', 'BEANSTALK'),

      waitForConnections: true,

      connectionLimit: 10,

      queueLimit: 0,

      charset: 'utf8mb4',

      ssl:
        this.config.get<string>('DB_SSL') === 'true'
          ? { rejectUnauthorized: false }
          : undefined,
    });
  }

  async onModuleInit() {
    const connection = await this.pool.getConnection();

    try {
      await connection.ping();

      this.logger.log('MySQL Database Connected Successfully!');
    } finally {
      connection.release();
    }
  }

  async query<T = any>(
    sql: string,
    params: any[] = [],
  ): Promise<T> {
    const [rows] = await this.pool.execute(sql, params);

    return rows as T;
  }

  getPool(): Pool {
    return this.pool;
  }

  async onModuleDestroy() {
    await this.pool.end();

    this.logger.log('MySQL Database Connection Closed');
  }
}
    