import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import jwt from 'jsonwebtoken';

if (existsSync(resolve('.env'))) {
  process.loadEnvFile(resolve('.env'));
}

const id = process.argv[2] ?? '1';

// Restringe la generación de tokens a entornos locales autorizados.
if (
  !['development', 'test'].includes(process.env.NODE_ENV) ||
  process.env.AUTH_MODE !== 'local' ||
  !['127.0.0.1', '::1'].includes(process.env.API_HOST) ||
  Buffer.byteLength(process.env.LOCAL_TOKEN_SECRET ?? '') < 32
) {
  throw new Error(
    'El token requiere una configuración local válida. Ejecute primero npm run local:setup.',
  );
}

// Valida el identificador dentro del rango entero sin signo de 32 bits.
if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 4294967295) {
  throw new Error('ID de usuario inválido');
}

// Genera un token compatible con la autenticación local de la API.
console.log(
  jwt.sign({}, process.env.LOCAL_TOKEN_SECRET, {
    algorithm: 'HS256',
    subject: id,
    issuer: 'cocina-local',
    audience: 'cocina-iv',
    expiresIn: '1h',
  }),
);