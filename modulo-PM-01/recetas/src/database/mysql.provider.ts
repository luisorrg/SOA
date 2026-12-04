import { Provider } from '@nestjs/common';
import { createPool, Pool } from 'mysql2/promise';

export const MYSQL_POOL = 'MYSQL_POOL';

export const mysqlPoolProvider: Provider = {
  provide: MYSQL_POOL,
  useFactory: (): Pool | null => {
    if (process.env.USE_REAL_DB !== 'true') {
      return null;
    }

    return createPool({
      host: process.env.DB_HOST ?? 'localhost',
      port: Number(process.env.DB_PORT ?? 3306),
      user: process.env.DB_USER ?? 'root',
      password: process.env.DB_PASSWORD ?? '',
      database: process.env.DB_NAME ?? 'cocina_economica',
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
      waitForConnections: true,
      connectionLimit: 10,
      decimalNumbers: true,
    });
  },
};