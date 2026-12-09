# Guía de Integración — Usuarios y Seguridad (PM-07)

**Responsable:** Fernando Alcantar (`PM-07`)
**Módulo:** `modulo-BC-03` (NestJS + TypeScript + MySQL)
**Audiencia:** `FE-01` (Frontend), `Backend · Pedidos y menú`, `Backend · Inventario y ventas`, `DA-03` (contratos SOA) y `QA-04`.

---

## 1. Configuración requerida (`.env`)

Además de las variables de base de datos (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`), configurar:

```env
JWT_SECRET=<clave aleatoria de 32 o más caracteres>
JWT_EXPIRES_IN_SECONDS=28800
PM07_SERVICE_TOKEN=<secreto aleatorio independiente de al menos 32 caracteres>
HABILITAR_ALMACEN=false
```

* **`JWT_SECRET` es obligatorio.** Si falta o tiene menos de 32 caracteres, el servidor no arranca. Para generar uno:
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
* **`JWT_EXPIRES_IN_SECONDS`:** duración del token. Por defecto 28800 (8 horas).
* **`PM07_SERVICE_TOKEN`:** secreto independiente para la comunicación entre PM-07 e IV-04/05/07. Genera un valor aleatorio con el mismo comando de `JWT_SECRET` y copia exactamente el mismo valor en el `.env` del backend agrupado.
* **`HABILITAR_ALMACEN`:** mientras la propietaria/PM no autorice el perfil Almacén (`DP-08`), debe quedar en `false`. Con `false` no se pueden crear cuentas con rol `ALMACEN`, asignarlo ni reactivar cuentas que ya lo tengan.

---

## 1.1. Crear la primera administradora

Los datos de prueba SQL contienen la cuenta `propietaria` con el hash `HASH_DEMO_NO_VALIDO`; esa cuenta **no permite iniciar sesión**. Después de ejecutar las migraciones y los datos de prueba, crea las credenciales reales desde la carpeta PM-07:

```powershell
npm run bootstrap:admin
```

El script solicita nombre, usuario, correo y contraseña (la contraseña se captura sin mostrarla). Si encuentra únicamente la cuenta ADMIN de demostración con hash inválido, la configura con el hash bcrypt real. Si ya existe una administradora activa con credenciales, se detiene sin modificarla. La contraseña debe tener al menos 12 caracteres.

Ejecuta este paso una sola vez al preparar una base nueva. No compartas la contraseña ni la guardes en el repositorio.

## 2. Endpoints de autenticación (`/api/auth`)

### Iniciar sesión
* **`POST /api/auth/login`** (público)
* **Body:**
  ```json
  {
    "identificador": "propietaria@cocina.test",
    "password": "tu_password"
  }
  ```
  *(También acepta `"usuario"` o `"correo"` en lugar de `"identificador"`; el usuario o el correo no distinguen mayúsculas).*
* **Respuesta `201`:**
  ```json
  {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "usuario": {
      "id": 1,
      "nombre": "Propietaria",
      "usuario": "propietaria",
      "correo": "propietaria@cocina.test",
      "rolId": 1,
      "rol": "ADMIN"
    }
  }
  ```
* **Errores:** `400` (faltan campos), `401` (credenciales inválidas o cuenta/rol desactivado).

### Consultar sesión actual
* **`GET /api/auth/me`** (requiere `Authorization: Bearer <token>`)
* **Respuesta `200`:** `{ "usuario": { id, nombre, usuario, correo, rolId, rol } }` con el rol **actual** en base de datos.

### Introspección para IV-04/05/07
* **`POST /api/auth/introspect`** (servicio-a-servicio; no es una ruta pública para navegadores).
* **Header:** `Authorization: Bearer <PM07_SERVICE_TOKEN>`; la credencial debe tener al menos 32 caracteres y coincidir con `PM07_SERVICE_TOKEN` del backend agrupado.
* **Body form-urlencoded:** `token=<token de usuario>&token_type_hint=access_token`.
* **Respuesta:** `{ "active": true, "sub": "<id de usuario>", "rol": "<rol actual>" }` para una sesión vigente; `{ "active": false, "sub": null }` para un token inválido, vencido, revocado o una cuenta inactiva.
* En desarrollo local se permite HTTP únicamente en loopback. En producción debe usarse HTTPS.

### Cerrar sesión
* **`POST /api/auth/logout`** (requiere `Authorization: Bearer <token>`)
* **Respuesta `201`:** `{ "mensaje": "Sesión cerrada correctamente" }`.
* El token queda revocado y cualquier petición posterior con él devuelve `401`.

---

## 3. Gestión de usuarios (`/api/usuarios`)

Todos los endpoints requieren token válido y rol **`ADMIN`**:

| Método y ruta | Propósito | Body requerido |
| :--- | :--- | :--- |
| `POST /api/usuarios` | Alta de cuenta | `{ nombre, correo, password (mín. 8), rolId, usuario?, telefono? }` |
| `GET /api/usuarios` | Listar cuentas | — |
| `GET /api/usuarios/:id` | Consultar cuenta por ID | — |
| `PATCH /api/usuarios/:id/estado` | Activar o dar de baja | `{ "estado": "activo" \| "inactivo" }` |
| `PATCH /api/usuarios/:id/rol` | Cambiar rol | `{ "rolId": 2 }` |

**Reglas que aplica el servicio:**

* **Baja (`estado: "inactivo"`):** la cuenta conserva su historial, pero pierde el acceso de inmediato en `login` y en cualquier ruta protegida (`401`).
* **No se puede dejar el sistema sin administradora:** desactivar o quitar el rol `ADMIN` a la única administradora activa devuelve `400`.
* **Rol válido:** el rol debe existir y estar activo (`400` si no).
* **Perfil Almacén (`DP-08`):** con `HABILITAR_ALMACEN=false`, asignar el rol `ALMACEN` o reactivar una cuenta con ese rol devuelve `400`.
* **Alta:** correo con formato válido; si el correo o el usuario ya existen, `409`.
* Cada alta, cambio de estado y cambio de rol queda registrado en la bitácora del servidor con la cuenta que lo hizo.

---

## 4. Roles del sistema (según `BD-03` y `DA-02`)

| `rolId` | `nombre` | Alcance principal |
| :---: | :--- | :--- |
| `1` | `ADMIN` | Administración total, usuarios, menú, compras, autorizaciones, cancelaciones y reportes |
| `2` | `CAJERO` | Pedidos, pagos, tickets |
| `3` | `COCINA` | Preparación, lotes, estados de pedido |
| `4` | `ALMACEN` | Consulta de lotes, conteos físicos y diferencias *(deshabilitado hasta la aprobación de `DP-08`)* |

La tabla `roles` puede contener roles adicionales; la lista vigente se consulta con `SELECT id, nombre, activo FROM roles`.

---

## 5. Permisos por endpoint

### Ya implementados en este módulo

| Endpoint | Roles permitidos |
| :--- | :--- |
| `POST /api/auth/login` | Público |
| `GET /api/auth/me`, `POST /api/auth/logout` | Cualquier cuenta autenticada |
| `/api/usuarios/*` | `ADMIN` |
| `/api/ventas` (alta, listado, consulta) y `POST /api/ventas/:id/pagos` | `ADMIN`, `CAJERO` |
| `/api/ventas/:ventaId/comprobantes` | `ADMIN`, `CAJERO` |
| `/api/facturas` | `ADMIN`, `CAJERO` *(propuesta; DA-02 no define facturación en su matriz, por confirmar con IV-05)* |

> **Cambio importante:** `ventas`, `pagos`, `comprobantes` y `facturas` ahora exigen token. El campo `usuarioId` **ya no se envía en el body**: el servicio toma la cuenta que cobra o factura del token. Si el cliente lo manda, se ignora.

### Referencia para los demás servicios (matriz de `DA-02` §3)

| Acción | Roles permitidos |
| :--- | :--- |
| Consultar menú y precios | Todos |
| Registrar pedido / modificar pedido Pendiente | `ADMIN`, `CAJERO` |
| Modificar pedido en preparación | Autoriza `ADMIN` (ver `DP-04`) |
| Actualizar preparación, listo y entrega | `ADMIN`, `COCINA` (`CAJERO` apoya la entrega) |
| Modificar menú, precios y recetas | `ADMIN` |
| Consultar existencias y lotes | Todos |
| Registrar conteo físico | `ADMIN`, `ALMACEN` |
| Reportar diferencias | `ADMIN`, `COCINA`, `ALMACEN` |
| Ajustar inventario oficial | `ADMIN` |
| Registrar compra/recepción | `ADMIN` (`ALMACEN` sujeto a permiso) |
| Registrar pagos | `ADMIN`, `CAJERO` |
| Cancelar venta cobrada / devolver | `ADMIN` |
| Reportes financieros completos | `ADMIN` |

---

## 6. Formato de errores

Todos los errores tienen la misma forma:

```json
{ "message": "Texto del error", "error": "Unauthorized", "statusCode": 401 }
```

| Código | Cuándo | Mensajes habituales |
| :---: | :--- | :--- |
| `400` | Datos inválidos o regla de negocio | `rolId debe ser un número válido`, `No se puede desactivar a la única administradora activa` |
| `401` | Sin sesión válida | `Se requiere token de autenticación`, `Token expirado`, `La sesión ha sido cerrada`, `Cuenta inactiva o inexistente`, `Credenciales inválidas` |
| `403` | Sesión válida sin el rol requerido | `No tienes permisos para realizar esta acción` |
| `404` | Recurso inexistente | `Usuario no encontrado` |
| `409` | Duplicado | `El correo o el nombre de usuario ya está registrado` |

---

## 7. Cómo integrarlo en Frontend (`FE-01`)

1. Enviar credenciales a `POST /api/auth/login` y guardar el `token` y `usuario.rol`.
2. Incluir el header en todas las peticiones protegidas:
   ```http
   Authorization: Bearer <token>
   ```
3. Manejar los errores:
   * `401`: token faltante, expirado, cerrado o cuenta desactivada → redirigir a Login.
   * `403`: usuario autenticado sin el rol requerido → mostrar "permiso denegado".
4. Al cerrar sesión, llamar a `POST /api/auth/logout` y borrar el token del cliente.
5. Ocultar botones según el rol es solo cortesía de la interfaz: el servicio siempre valida los permisos.

---

## 8. Cómo validar identidad y permisos en otros servicios Backend

**Opción A — mismo proyecto NestJS (recomendada).** Importar `AuthGuard`, `RolesGuard` y `@Roles(...)`:

```ts
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'CAJERO')
@Post()
crearPedido(@Req() req: RequestConUsuario) {
  // req.usuario contiene { id, nombre, usuario, correo, rolId, rol }
}
```

El módulo donde se usen debe registrar `AuthService`, `AuthGuard`, `RolesGuard` y el proveedor de MySQL (ver `app.module.ts`). La identidad de quien opera debe tomarse de `req.usuario.id`, nunca del body.

**Opción B — servicio independiente (SOA).** Reenviar el header `Authorization: Bearer <token>` a `GET /api/auth/me` del servicio de usuarios:

* `200` → sesión válida; la respuesta trae `id` y `rol` actualizados.
* `401` → token inválido, cerrado o cuenta desactivada.

> **No se recomienda verificar el JWT localmente con `JWT_SECRET`.** Eso solo comprueba firma y vencimiento: **no detecta** un logout ni una baja de cuenta hechos después de emitir el token (la revocación vive en este servicio). Si se usa de todos modos, hay que consultar además la base de datos para el estado `activo` y el rol vigente, y se acepta que un logout no se refleje.

---

## 9. Limitaciones conocidas

* **Revocación en memoria:** los tokens cerrados con logout se guardan en memoria del servicio. Reiniciar el servidor los vuelve válidos hasta que expiren (máximo 8 horas).
* **Bitácora:** el registro de quién hizo cada alta, baja o cambio de rol va a la bitácora del servidor, no a una tabla. La auditoría en base de datos (`RN-03`) requiere cambios en `BD-03`.
* **Una sola función por cuenta:** cada usuario tiene un único `rol_id`.

---

## 10. Pendientes sujetos a confirmación (`DA-02`)

* **`RN-01` (funciones múltiples):** si `BD-03` agrega una tabla usuario-roles, el token y `RolesGuard` pasarán de `rol: string` a `roles: string[]`.
* **`DP-04` (autorización de la propietaria):** si se confirma reautenticación por contraseña o PIN para acciones sensibles, se añadirá `POST /api/auth/autorizar`. El supuesto de DA-02 es que la propietaria se reautentica con **su propia cuenta**, sin compartir credenciales.
* **`DP-08` (perfil Almacén):** hoy deshabilitado. Si se aprueba, basta con `HABILITAR_ALMACEN=true` y crear las cuentas correspondientes.
