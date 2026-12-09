# Integración de autenticación PM-07

## Decisión de arquitectura

IV-04, IV-05 e IV-07 permanecen dentro de una sola aplicación NestJS, tal como fue acordado. No se separan en procesos distintos.

## Flujo de usuario

1. El frontend envía `POST /api/auth/login` a PM-07 con `{ identificador, password }`.
2. PM-07 verifica la cuenta, su estado, el rol y el hash bcrypt en MySQL.
3. PM-07 responde `{ token, usuario }`.
4. El frontend conserva el token durante la pestaña/sesión del navegador (`sessionStorage`).
5. Las llamadas posteriores envían `Authorization: Bearer <token>`.
6. Al recargar, el frontend consulta `GET /api/auth/me`; si el token no es válido, elimina la sesión y vuelve al login.
7. Al cerrar sesión, llama `POST /api/auth/logout` y elimina el token local incluso si PM-07 no responde.

## Variables

Frontend `.env` (basado en `.env.example`):

```env
VITE_PM07_URL=http://localhost:3008
```

PM-07 `.env` (basado en `02-BACKEND/PM/PM-07/.env.example`):

```env
PORT=3008
CORS_ORIGIN=http://localhost:5173
JWT_SECRET=<secreto aleatorio de al menos 32 caracteres>
PM07_SERVICE_TOKEN=<secreto aleatorio de al menos 32 caracteres>
```

Backend agrupado IV-04/05/07 `.env` (basado en su `.env.example`):

```env
NODE_ENV=development
AUTH_MODE=pm07
PM07_INTROSPECTION_URL=http://127.0.0.1:3008/api/auth/introspect
PM07_SERVICE_TOKEN=<exactamente el mismo secreto configurado en PM-07>
```

El endpoint de introspección usa una credencial servicio-a-servicio independiente del token de usuario. En producción debe usarse HTTPS y un secreto distinto por entorno. HTTP solo se permite en loopback durante desarrollo.

## Importante: compatibilidad de token

PM-07 emite un token firmado con HS256 y claims propios (`sub`, `rol`, `jti`, `iat`, `exp`). El servicio agrupado IV-04/05/07 no verifica directamente ese formato: consulta un endpoint de introspección. Por eso se agregó `POST /api/auth/introspect`, protegido con `PM07_SERVICE_TOKEN`, que devuelve `{ active: true, sub, rol }` para tokens vigentes y `{ active: false, sub: null }` para tokens inválidos o vencidos.

## Seguridad y límites

- El token se guarda en `sessionStorage`, no en `localStorage`; se elimina al cerrar sesión o recibir 401. Aun así, un XSS podría leerlo: mantener dependencias actualizadas y aplicar CSP/sanitización.
- No se crean usuarios ni contraseñas por defecto. Deben existir usuarios con `password_hash` bcrypt y roles activos en la base compartida.
- La protección real de cada operación depende de que cada API aplique sus guards y permisos. Ocultar pantallas en React no sustituye la autorización del backend.
- El logout PM-07 mantiene la revocación en memoria del proceso; si PM-07 se reinicia, las revocaciones previas se pierden, aunque los tokens siguen sujetos a expiración y estado actual del usuario.
