# Observaciones técnicas de integración

## Bloqueantes

- ~~PM-01 catálogo de platillos no está implementado~~ — **Resuelto (dic. 2026):** PM-01 vive en `02-BACKEND/PM/PM-01` (puerto 3011) y PM-05 lo consulta en modo real.
- IV-04/05/07 permanece agrupado en una sola aplicación NestJS por acuerdo del equipo. Se ejecuta como un único proceso y no se considera una corrección pendiente.
- El login del frontend ya se conectó a PM-07: login, restauración de sesión con `/api/auth/me`, logout y envío de Bearer en las llamadas del frontend. El token se guarda en `sessionStorage` y se elimina ante 401.
- Las APIs deben compartir contrato de errores, autenticación, nombres de campos y prefijos de rutas.

## Riesgos

- PM-05 y el antiguo `PM-01/recetas` son dos proyectos que parecen recetas; el Excel asigna recetas a PM-05. El proyecto PM-01/recetas no se inicia como servicio independiente.
- PM-01/ventas es un scaffold y se solapa por nombre de dominio con IV-04. No iniciarlo.
- IV-06 reporta ventas y el paquete IV-04/05/07 también puede exponer reportes/consultas. Definir un dueño único de cada endpoint.
- Los servicios usan configuraciones y stacks ligeramente distintos (Nest CLI y servicios Node/TypeScript). Instalar dependencias por proyecto con `npm ci`, no en la raíz global.
- PM-05 y PM-06 tienen todos los interruptores `USE_REAL_*` en `true`; PM-04 usa MySQL por defecto (`USE_REAL_DB=true`).
- El paquete IV-04/05/07 usa configuración MySQL distinta a los servicios IV/PM. Asegurar que apunta al mismo esquema y usuario dedicado.

## Seguridad

- Los `.env` reales se excluyeron del paquete organizado. Crear los `.env` localmente a partir de ejemplos.
- Rotar cualquier credencial real que haya estado dentro del ZIP original o repositorio.
- No usar root para la API. No publicar JWT_SECRET, tokens de servicio ni contraseñas.
- La introspección de PM-07 está implementada en `POST /api/auth/introspect` y protegida por `PM07_SERVICE_TOKEN`. Debe configurarse exactamente el mismo secreto en PM-07 y en el backend agrupado; usar HTTPS fuera de loopback.

## Validación pendiente

No se declara que el sistema compile o funcione extremo a extremo: no se pudieron instalar dependencias en el entorno de revisión por falta de acceso a los paquetes npm. La compilación y las pruebas HTTP deben ejecutarse en Windows después de `npm ci`, con MySQL real. El primer usuario administrador debe configurarse con `npm run bootstrap:admin` desde PM-07; los hashes de demostración SQL no permiten iniciar sesión.


## Corrección posterior: administración real de usuarios (PM-07)

- FE-01/Usuarios ahora consulta `GET /api/usuarios` de PM-07 y muestra los registros de MySQL; se retiró el arreglo fijo de seis usuarios de demostración.
- El alta envía `nombre`, `usuario`, `correo`, `telefono`, `password` y `rolId` a `POST /api/usuarios`. La contraseña es obligatoria (mínimo 8 caracteres) y PM-07 la guarda con bcrypt.
- La edición de datos generales usa `PATCH /api/usuarios/:id`; los cambios de rol y estado usan los endpoints existentes.
- El catálogo de roles mostrado corresponde a los IDs de la migración 010: ADMIN=1, CAJERO=2, COCINA=3, CONSULTA=5. ALMACEN no se ofrece porque PM-07 lo mantiene deshabilitado por defecto (`HABILITAR_ALMACEN=false`).
- La eliminación física no se ofrece desde el frontend; se conserva la desactivación de cuentas para proteger referencias históricas y evitar borrar al único administrador activo.
- Esta corrección aplica al módulo Usuarios. Otros módulos FE (por ejemplo Perfiles, menú, dashboard y algunas pantallas de operación) aún contienen datos de demostración y requieren integración individual con sus APIs.
- PM-03: se añadió el import faltante de `Max` desde `class-validator` en `crear-pedido.dto.ts`.


## Integración completa (diciembre 2026)

- PM-01 integrado (puerto 3011) con `GET /api/health`; ver `02-BACKEND/PM/PM-01/README.md`.
- Frontend sin datos de demostración: cada pantalla consume su microservicio y envía el `usuarioId` de la sesión de PM-07.
- Corregido: Pedidos llamaba a PM-02 (3003) en vez de PM-03 (3004); `VITE_PM05_URL`/`VITE_PM06_URL` sin `/api` (404); «Avisos de faltantes» creaba una preparación real para verificar existencias.
- Corregido: `LIMIT ? OFFSET ?` con números en PM-03 e IV-03 (MySQL 8.0.22+ los rechaza en sentencias preparadas).
- PM-04 con repositorio MySQL; PM-07 con `GET /api/roles`; IV-04/05/07 permite el origen `http://localhost:5173`.
- Pasos de preparación, ejecución y guía de QA: `README.md` de la raíz.
