import { ConfigService } from '@nestjs/config';
import { createPool, Pool } from 'mysql2/promise';

export function crearPool(cfg: ConfigService): Pool {
  return createPool({
    host: cfg.get<string>('DB_HOST', 'localhost'),
    port: Number(cfg.get('DB_PORT', 3306)),
    user: cfg.get<string>('DB_USER', 'root'),
    password: cfg.get<string>('DB_PASSWORD', ''),
    database: cfg.get<string>('DB_NAME', 'cocina_economica'),
    ssl: cfg.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : undefined,
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: true,
    decimalNumbers: true,
  });
}
