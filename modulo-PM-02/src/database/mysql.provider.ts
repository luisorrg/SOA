import { Inject, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { createPool } from 'mysql2/promise';
import type { Pool } from 'mysql2/promise';

export const MYSQL_POOL = 'MYSQL_POOL';

export const mysqlProvider = {
  provide: MYSQL_POOL,
  useFactory: (): Pool =>
    createPool({
      host: process.env.DB_HOST ?? 'localhost',
      port: Number(process.env.DB_PORT ?? 3306),
      user: process.env.DB_USER ?? 'root',
      password: process.env.DB_PASSWORD ?? '',
      database: process.env.DB_NAME ?? 'cocina_economica',
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 100,
      connectTimeout: 10000,
      decimalNumbers: true,
      dateStrings: true,
    }),
};

@Injectable()
class MysqlLifecycle implements OnApplicationShutdown {
  constructor(@Inject(MYSQL_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

@Module({
  providers: [mysqlProvider, MysqlLifecycle],
  exports: [MYSQL_POOL],
})
export class DatabaseModule {}
