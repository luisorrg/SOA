import { isIP } from 'node:net';
import { readFileSync } from 'node:fs';

// Valida que los puertos estén dentro del rango permitido.
function port(value: string | undefined, fallback: number) {
  const n = Number(value ?? fallback);

  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    throw new Error('Puerto inválido');
  }

  return n;
}

export function configuration(env: NodeJS.ProcessEnv = process.env) {
  const host = env.API_HOST ?? '127.0.0.1';
  const local = env.AUTH_MODE === 'local';

  // Restringe la autenticación local a entornos de desarrollo y pruebas.
  if (
    local &&
    (!['development', 'test'].includes(env.NODE_ENV ?? '') ||
      !['127.0.0.1', '::1'].includes(host) ||
      Buffer.byteLength(env.LOCAL_TOKEN_SECRET ?? '') < 32)
  ) {
    throw new Error('El modo local requiere development/test, loopback y una clave de 32 bytes como mínimo');
  }

  if (!local && env.AUTH_MODE && env.AUTH_MODE !== 'pm07') {
    throw new Error('AUTH_MODE inválido');
  }

  // Verifica los requisitos de seguridad de la integración con PM-07.
  const endpoint = env.PM07_INTROSPECTION_URL;

  if (!local && endpoint) {
    const url = new URL(endpoint);

    if (url.protocol !== 'https:' || url.username || url.password || !env.PM07_SERVICE_TOKEN) {
      throw new Error('Configura HTTPS y la credencial de servicio de PM-07');
    }
  }

  if (!isIP(host) && host !== 'localhost') {
    throw new Error('API_HOST debe ser una dirección IP o localhost');
  }

  // Normaliza y valida los orígenes autorizados mediante CORS.
  const origins = (env.CORS_ORIGINS ?? 'http://127.0.0.1:5173')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

  for (const origin of origins) {
    const url = new URL(origin);

    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) {
      throw new Error('Origen CORS inválido');
    }
  }

  return {
    host,
    port: port(env.PORT, 3000),
    local,
    endpoint,
    origins,
    secret: env.LOCAL_TOKEN_SECRET,
    serviceToken: env.PM07_SERVICE_TOKEN,

    // Configuración de conexiones, precisión monetaria y seguridad de MySQL.
    mysql: {
      host: env.MYSQL_HOST ?? '127.0.0.1',
      port: port(env.MYSQL_PORT, 3306),
      user: env.MYSQL_USER ?? 'cocina_api',
      password: env.MYSQL_PASSWORD,
      database: env.MYSQL_DATABASE ?? 'cocina_economica',
      decimalNumbers: false,
      dateStrings: true,
      supportBigNumbers: true,
      connectionLimit: 12,
      queueLimit: 80,
      connectTimeout: 4000,
      serverPublicKey: env.MYSQL_SERVER_PUBLIC_KEY
        ? readFileSync(env.MYSQL_SERVER_PUBLIC_KEY, 'utf8')
        : undefined,
      ssl: env.MYSQL_SSL_CA
        ? { ca: readFileSync(env.MYSQL_SSL_CA), rejectUnauthorized: true }
        : undefined,
    },
  };
}

export const CONFIG = Symbol('CONFIG');
export type Config = ReturnType<typeof configuration>;