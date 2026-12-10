import { ConfigService } from '@nestjs/config';
import { createPool, Pool, PoolOptions } from 'mysql2/promise';

const LOOPBACK = ['localhost', '127.0.0.1', '::1'];

export function crearPool(cfg: ConfigService): Pool {
  const host = cfg.get<string>('DB_HOST', 'localhost');
  const opciones: PoolOptions & { allowPublicKeyRetrieval?: boolean } = {
    host,
    port: Number(cfg.get('DB_PORT', 3306)),
    user: cfg.get<string>('DB_USER', 'root'),
    password: cfg.get<string>('DB_PASSWORD', ''),
    database: cfg.get<string>('DB_NAME', 'cocina_economica'),
    ssl: cfg.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : undefined,
    // MySQL 8 (caching_sha2_password) pide la llave pública del servidor cuando no hay TLS.
    // En localhost no hay red de por medio, así que se permite pedirla; para un servidor
    // remoto usa DB_SSL=true o DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true bajo tu propio riesgo.
    allowPublicKeyRetrieval:
      LOOPBACK.includes(host) || cfg.get('DB_ALLOW_PUBLIC_KEY_RETRIEVAL') === 'true',
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: true,
    decimalNumbers: true,
  };
  return createPool(opciones);
}
