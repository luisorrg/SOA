import { createPool } from 'mysql2/promise';

export const MYSQL_POOL = 'MYSQL_POOL';

export const mysqlProvider = {
  provide: MYSQL_POOL,

  useFactory: () => {
    return createPool({
      host: process.env.DB_HOST ?? 'localhost',
      port: Number(process.env.DB_PORT || 3306),

      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME ?? 'cocina_economica',

      // TiDB Cloud exige TLS; un MySQL local normalmente no lo tiene.
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,

      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 5000,
      enableKeepAlive: true,
      // DECIMAL(10,2) llega como número (19.99) y no como texto ("19.99").
      decimalNumbers: true,
    });
  },
};
