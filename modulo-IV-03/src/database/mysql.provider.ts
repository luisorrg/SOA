import { createPool } from 'mysql2/promise';

export const MYSQL_POOL = 'MYSQL_POOL';

/**
 * Pool único para todo IV-03.
 *
 * - dateStrings: las fechas DATE/DATETIME llegan como texto y no se reinterpretan
 *   con la zona horaria de Node.
 * - decimalNumbers se deja en false (valor por defecto): los DECIMAL llegan como
 *   string y no se pierde precisión al devolverlos.
 */
export const mysqlProvider = {
  provide: MYSQL_POOL,

  useFactory: () => {
    return createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),

      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,

      // TiDB Cloud exige TLS; un MySQL local normalmente no lo tiene.
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,

      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      dateStrings: true,
    });
  },
};
