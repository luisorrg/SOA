# SOA – Cocina Económica

Sistema de gestión para una cocina económica construido con **microservicios** (NestJS + TypeScript), una **base de datos MySQL compartida** y un **frontend React + Vite**. Este documento explica cómo preparar todo en una computadora con Windows, cómo arrancarlo y cómo probarlo de forma local.

> Todo se ejecuta en `localhost`. No se necesita internet salvo para instalar dependencias con `npm`.

---

## 1. Arquitectura y puertos

```text
                    Navegador  →  http://localhost:5173  (01-FRONTEND)
                                      │  (token de PM-07 en cada llamada)
 ┌────────────────────────────────────┼───────────────────────────────────────┐
 │ PM-07 Usuarios/seguridad :3008     │      IV-01 Inventario        :3000      │
 │ PM-01 Catálogo platillos :3011 ◄───┤      IV-02 Movimientos/lotes :3001     │
 │ PM-02 Menú del día       :3003     │      IV-03 Compras/proveed.  :3002     │
 │ PM-03 Registro pedidos   :3004     │      IV-04/05/07 Ventas, pagos,        │
 │ PM-04 Estados de pedidos :3005     │             facturas, rep. compras :3010│
 │ PM-05 Recetas            :3006 ────┘ (valida platillos contra PM-01)        │
 │ PM-06 Preparación        :3007 → PM-05 + IV-02    IV-06 Reporte ventas :3009 │
 └──────────────────────────────── MySQL 8 · base cocina_economica ────────────┘
```

| Servicio | Carpeta | Puerto | Ruta base |
|---|---|---:|---|
| IV-01 Inventario (ingredientes, existencias, lotes) | `02-BACKEND/IV/IV-01` | 3000 | `/api/...` |
| IV-02 Movimientos, kardex y consumos | `02-BACKEND/IV/IV-02` | 3001 | `/api/movimientos` |
| IV-03 Compras y proveedores | `02-BACKEND/IV/IV-03` | 3002 | `/api/compras`, `/api/proveedores` |
| PM-02 Menú del día | `02-BACKEND/PM/PM-02` | 3003 | `/api/menus` (solo `127.0.0.1`) |
| PM-03 Registro de pedidos | `02-BACKEND/PM/PM-03` | 3004 | `/api/pedidos` (solo `127.0.0.1`) |
| PM-04 Estados de pedidos | `02-BACKEND/PM/PM-04` | 3005 | `/pedidos/:id/estado` |
| PM-05 Recetas y rendimientos | `02-BACKEND/PM/PM-05` | 3006 | `/api/recetas` |
| PM-06 Preparación y consumo | `02-BACKEND/PM/PM-06` | 3007 | `/api/preparaciones` |
| PM-07 Usuarios, perfiles y autenticación | `02-BACKEND/PM/PM-07` | 3008 | `/api/auth`, `/api/usuarios`, `/api/roles` |
| IV-06 Reporte de ventas | `02-BACKEND/IV/IV-06` | 3009 | `/` |
| IV-04/05/07 Ventas, pagos, facturación interna y reporte de compras (una sola app, por acuerdo del equipo) | `02-BACKEND/IV/IV-04-05-07-IMPLEMENTACION-ACTUAL` | 3010 | `/api/...` (solo `127.0.0.1`) |
| **PM-01 Catálogo de platillos** | `02-BACKEND/PM/PM-01` | **3011** | `/api/platillos`, `/api/health` |
| Frontend (FE-01 a FE-04) | `01-FRONTEND/CocinaEconomica-Frontend` | 5173 | `http://localhost:5173` |

Otras carpetas: `03-BASE-DE-DATOS/CANONICA-PROPUESTA` (esquema oficial y datos de prueba), `04-DOCUMENTACION`, `05-SCRIPTS` (instalación, arranque y verificación) y `99-REFERENCIAS` (versiones alternativas que **no** se ejecutan).

---

## 2. Requisitos

| Programa | Versión | Notas |
|---|---|---|
| Node.js | 22 LTS (mínimo 20.19) | Incluye `npm`. Verifica con `node -v`. |
| MySQL Server | 8.0.16 o superior | Necesario para que se apliquen los `CHECK`. |
| MySQL Workbench | opcional | Útil para ver las tablas. |
| PowerShell | 5.1 o superior | Viene con Windows. |

Si PowerShell bloquea los scripts, ejecútalos con `powershell -ExecutionPolicy Bypass -File ...` (como en los ejemplos) o, una sola vez, `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

Todos los comandos se ejecutan **desde la carpeta raíz del proyecto** (`C:\SOA_Organizado`).

---

## 3. Preparación (una sola vez)

### Paso 1 · Base de datos

**Opción A — script (recomendada).** Con `mysql.exe` en el PATH:

```powershell
powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\preparar-base-de-datos.ps1
```

Pide la contraseña de `root` una vez y ejecuta, en orden:

1. `05-SCRIPTS/crear-base-y-usuario.sql` → crea la base `cocina_economica` y el usuario `cocina_api` (contraseña `Remoto2026`, la misma que traen los `.env`).
2. Las 9 migraciones de `03-BASE-DE-DATOS/CANONICA-PROPUESTA/migraciones` (010 → 090).
3. Los datos de prueba de `datos_prueba` (010 → 040). Para omitirlos: `-SinDatosDePrueba`.

**Opción B — MySQL Workbench.** Abre y ejecuta, en este orden: `05-SCRIPTS/crear-base-y-usuario.sql`; después, con `cocina_economica` como base activa, cada archivo de `migraciones/` (010 → 090) y luego cada archivo de `datos_prueba/` (010 → 040). Al final puedes ejecutar `datos_prueba/verificacion.sql`: cada consulta debe devolver **0 filas**.

> Los scripts SQL usan `CREATE TABLE IF NOT EXISTS` e `INSERT IGNORE`: se pueden volver a ejecutar sin duplicar datos. Si cambias la contraseña de `cocina_api`, cámbiala también en el `DB_PASSWORD` / `MYSQL_PASSWORD` de cada `.env`.

### Paso 2 · Dependencias

```powershell
powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\instalar-dependencias.ps1
```

Ejecuta `npm ci` en los 13 proyectos (si alguno falla, reintenta con `npm install`) y crea el `.env` de cada proyecto a partir de su `.env.example` cuando falte. Tarda varios minutos la primera vez.

### Paso 3 · Variables de entorno

Si ya tenías los `.env` de una versión anterior, aplica la configuración nueva (PM-01, PM-04, PM-05, IV-04/05/07 y frontend) con:

```powershell
powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\actualizar-env.ps1
```

El script copia cada `.env.example` sobre su `.env` y guarda el anterior como `.env.respaldo`.

Cada proyecto ya incluye su `.env` con la configuración local (puertos de la tabla, MySQL en `localhost:3306`, usuario `cocina_api`). Solo hay que revisar:

- **PM-07 y IV-04/05/07** comparten `PM07_SERVICE_TOKEN`; el valor debe ser **idéntico** en `02-BACKEND/PM/PM-07/.env` y en `02-BACKEND/IV/IV-04-05-07-IMPLEMENTACION-ACTUAL/.env`. `JWT_SECRET` de PM-07 debe tener al menos 32 caracteres. Para generar uno nuevo:
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- **Frontend** (`01-FRONTEND/CocinaEconomica-Frontend/.env`): contiene la URL de cada servicio (`VITE_PM01_URL`, `VITE_PM03_URL`, `VITE_IV04_URL`, …). No hace falta cambiarlo si usas los puertos de la tabla.
- **PM-05**: `USE_REAL_PM01=true` (valida cada receta contra PM-01 real). Los demás interruptores `USE_REAL_*` están en `true`.
- **PM-04**: `USE_REAL_DB=true` (estados en las tablas `pedidos` y `pedidos_historial`).

### Paso 4 · Primera cuenta de administración

Los usuarios de los datos de prueba tienen un hash inválido a propósito y **no** pueden iniciar sesión. Crea la cuenta ADMIN (contraseña de 12 caracteres o más):

```powershell
cd 02-BACKEND\PM\PM-07
npm run bootstrap:admin
cd ..\..\..
```

Después de iniciar el sistema, desde **Administración → Usuarios** se crean las cuentas para cada perfil (CAJERO, COCINA, CONSULTA). El perfil ALMACEN está deshabilitado mientras `HABILITAR_ALMACEN=false` en PM-07.

---

## 4. Ejecución

### Arrancar todo

```powershell
powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\iniciar-sistema.ps1
```

Abre una ventana de PowerShell por servicio (el título indica servicio y puerto), carga su `.env` y ejecuta `npm run start:dev` (o el equivalente). Espera a que cada ventana muestre su puerto (la primera compilación tarda ~30–60 s).

### Comprobar que todo responde

```powershell
powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\verificar-servicios.ps1
```

Debe mostrar `[OK]` en los 13 servicios. `[APAGADO]` indica que el servicio no arrancó: revisa su ventana. `GET http://localhost:3011/api/health` (PM-01) responde 503 si el servicio está encendido pero no llega a MySQL.

### Usar el sistema

Abre **http://localhost:5173** (usa `localhost`, no `127.0.0.1`: es el origen que permiten los servicios por CORS) e inicia sesión con la cuenta ADMIN.

### Arrancar un servicio por separado

```powershell
cd 02-BACKEND\PM\PM-01
npm run start:dev
```

Los proyectos NestJS leen su `.env` (`--env-file .env` o `dotenv`). Si un servicio no lo lee por sí mismo, arráncalo con `iniciar-sistema.ps1`, que carga el `.env` antes de iniciar.

### Detener

Cierra las ventanas abiertas por `iniciar-sistema.ps1`. Ver `05-SCRIPTS/detener-instrucciones.txt` para localizar procesos por puerto.

---

## 5. Pruebas automatizadas

| Proyecto | Unitarias | Integración / e2e |
|---|---|---|
| PM-01 | `npm test` (54 pruebas, sin base de datos) | `npm run test:e2e` con `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` definidos (si no, se omiten) |
| PM-04 | `npm test` | `npm run test:e2e` (usa pedidos de ejemplo en memoria; no toca MySQL) |
| IV-01, IV-06, PM-07 | `npm test` | `npm run test:e2e` |
| IV-02, IV-03 | `npm test` | — |
| PM-02, PM-03 | `npm test` | PM-02: `npm run test:integration` (requiere `.env.test`) |
| PM-05 | `npm test` | `npm run test:e2e` |
| IV-04/05/07 | `npm test` (en su raíz) | `npm run test:e2e` |
| Frontend | `npm run build` (compila TypeScript y empaqueta) | — |

Base de datos: `03-BASE-DE-DATOS/CANONICA-PROPUESTA/datos_prueba/verificacion.sql` debe devolver 0 filas en cada consulta.

---

## 6. Guía rápida para QA (flujo de extremo a extremo)

Datos de prueba disponibles tras el Paso 1: platillos 10–22 (tacos, hamburguesa, papas, agua de jamaica, combo «Menú familiar», bebidas de reventa), menú **2026-12-01 PUBLICADO** y 2026-12-02 en borrador, pedidos 1 (PENDIENTE), 2 (EN_PREPARACION) y 3 (ENTREGADO), ventas 1 (PAGADA) y 2 (PARCIAL), recetas de los platillos 10, 11, 12, 14 y 20, ingredientes con lotes y proveedores.

| # | Pantalla (menú lateral) | Qué probar | Servicio |
|---|---|---|---|
| 1 | Inicio de sesión | Entrar con la cuenta ADMIN; recargar la página mantiene la sesión; «Cerrar sesión» la termina. | PM-07 |
| 2 | Panel principal | Los indicadores muestran cifras reales (o «—» si ese servicio está apagado). | varios |
| 3 | Administración → Usuarios | Crear una cuenta CAJERO y una COCINA; cambiar rol y estado. | PM-07 |
| 4 | Administración → Perfiles y permisos | Ver perfiles, cuentas por perfil, activar/desactivar un perfil (ADMIN no se puede desactivar). | PM-07 |
| 5 | Administración → Platillos | Registrar, editar precio, marcar agotado/disponible, desactivar y reactivar. Precio con más de 2 decimales o nombre repetido → error. No existe borrado físico. | **PM-01** |
| 6 | Administración → Menú del día | Crear un borrador para hoy con platillos del catálogo, publicarlo; un menú publicado ya no se edita. | PM-02 + PM-01 |
| 7 | Pedidos y cocina → Captura de pedidos | Registrar un pedido con fecha **2026-12-01** (o la del menú que publicaste); solo aparecen platillos vendibles de PM-01. Cambiar su estado (PENDIENTE → EN_PREPARACION → LISTO → ENTREGADO; cancelar pide motivo). | PM-03 + PM-04 + PM-01 |
| 8 | Pedidos y cocina → Vista de cocina / Lotes y porciones | Elegir un platillo con receta, calcular insumos y registrar una preparación (descuenta inventario en IV-02). | PM-05 + PM-06 + IV-02 |
| 9 | Pedidos y cocina → Avisos de faltantes | Verificar existencias para N porciones (solo consulta: no descuenta inventario). | PM-05 + IV-01 |
| 10 | Inventario y compras → Inventario / Lotes / Movimientos | Consultar existencias, lotes con caducidad y kardex. | IV-01 + IV-02 |
| 11 | Inventario y compras → Compras / Proveedores | Registrar una compra, abrir su detalle y «Recibir completa» (pide caducidad si el ingrediente la controla); se crean lotes y entradas. | IV-03 → IV-02 |
| 12 | Ventas y reportes → Ventas | «Nueva venta» con el número de un pedido (p. ej. 1); el importe sale del pedido. | IV-04 |
| 13 | Ventas y reportes → Pagos | Registrar un abono y luego liquidar; la venta pasa a PARCIAL y luego a PAGADA. | IV-04 |
| 14 | Ventas y reportes → Facturación | Generar factura interna de una venta PAGADA y un ticket/recibo. Son documentos internos (no CFDI). | IV-05 |
| 15 | Ventas y reportes → Reportes | Elegir periodo; ventas y compras reales, exportar CSV. Compras requiere rol ADMIN o CONSULTA. | IV-04 + IV-07 |

Pruebas negativas sugeridas: apagar un servicio y comprobar que la pantalla muestra un mensaje claro; intentar cobrar un pedido cancelado; pagar más que el saldo; crear una receta para una bebida o un platillo desactivado (PM-05 debe rechazarla).

---

## 7. Cambios de esta entrega

**PM-01 (nuevo, `02-BACKEND/PM/PM-01`)**
- Se integró el servicio de catálogo del paquete `modulo-PM-01` (carpeta `catalogo`): alta, edición, consulta, disponibilidad, desactivación lógica, reactivación y componentes de combos.
- Puerto 3011 (3010 es de la API agrupada IV-04/05/07), CORS para `localhost` y `127.0.0.1`, `GET /api/health` y valores por defecto para MySQL local.
- Las carpetas `recetas` y `ventas` de ese paquete no se integraron: duplican PM-05 e IV-04/PM-07 (ya existen en `99-REFERENCIAS/PM-01-CARPETA-RECETAS-Y-VENTAS`).

**Integración y correcciones en el resto del proyecto**
- PM-05 usa PM-01 real (`USE_REAL_PM01=true`).
- PM-04 guarda los estados en MySQL (`pedidos`, `pedidos_historial`) en lugar de pedidos de ejemplo en memoria; acepta los roles de PM-07 (ADMIN, CAJERO, COCINA). Se añadió `mysql2` y sus entradas en el `package-lock.json`.
- PM-07: nuevo `GET /api/roles` y `PATCH /api/roles/:id/estado` para la pantalla de perfiles.
- PM-03 e IV-03: `LIMIT ? OFFSET ?` se envía como texto; con números, MySQL 8.0.22+ responde «Incorrect arguments to mysqld_stmt_execute» y los listados fallaban.
- API agrupada IV-04/05/07: `CORS_ORIGINS` incluye `http://localhost:5173` (antes solo `127.0.0.1`).
- Frontend: se quitaron los datos de demostración y cada pantalla consume su servicio real (Platillos, Menú del día, Perfiles, Pedidos, Vista de cocina, Lotes y porciones, Avisos de faltantes, Lotes, Movimientos, Compras, Ventas, Pagos, Facturación, Reportes y Panel principal). El `usuarioId` que se envía a los servicios es el de la sesión de PM-07.
- Frontend: Pedidos apuntaba a PM-02 (3003) en lugar de PM-03 (3004); `VITE_PM05_URL`/`VITE_PM06_URL` no incluían `/api` y las llamadas a recetas y preparaciones daban 404; «Avisos de faltantes» registraba una preparación real (y descontaba inventario) solo para verificar existencias.
- Scripts: PM-01 en instalación y arranque, `preparar-base-de-datos.ps1`, `actualizar-env.ps1` y `verificar-servicios.ps1`.

---

## 8. Limitaciones conocidas

- **Secciones del menú** (desayuno/comida/cena) son solo visuales: el esquema de `menu_platillos` no guarda la sección. PM-02 no borra ni despublica menús; «Vaciar borrador» quita sus platillos.
- **Perfiles**: la tabla `roles` no guarda una matriz de permisos; cada servicio aplica sus propias reglas por rol.
- **Facturación**: documentos internos de IV-05, sin datos fiscales ni timbrado CFDI.
- **PM-04** identifica al usuario con los encabezados `x-usuario-id` / `x-usuario-rol` que envía el frontend desde la sesión de PM-07 (identidad provisional documentada por PM-04); los demás servicios, salvo PM-07 e IV-04/05/07, no validan el token.
- **Cliente y cajero** en ventas: la API de IV-04 no los devuelve en el listado; se muestran como «Público en general» / «—».
- **Revocación de sesiones** de PM-07 vive en memoria: si PM-07 se reinicia, los tokens siguen válidos hasta que expiran.

---

## 9. Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| «No se pudo conectar con …» en una pantalla | El servicio de ese módulo está apagado o aún compila | Revisa su ventana o ejecuta `verificar-servicios.ps1` |
| Error de CORS en la consola del navegador | Abriste `127.0.0.1:5173` | Usa `http://localhost:5173` |
| `EADDRINUSE` al iniciar | Puerto ocupado (otra copia del servicio) | Cierra la ventana anterior o libera el puerto (ver `detener-instrucciones.txt`) |
| `ER_ACCESS_DENIED_ERROR` | Contraseña de `cocina_api` distinta a la del `.env` | Ajusta `DB_PASSWORD` / `MYSQL_PASSWORD` |
| `ER_NO_SUCH_TABLE` | Faltan migraciones | Repite el Paso 1 |
| 401 al entrar a Ventas/Pagos/Facturación | `PM07_SERVICE_TOKEN` distinto entre PM-07 e IV-04/05/07, o PM-07 apagado | Copia el mismo valor en ambos `.env` y reinicia los dos |
| 403 en Reportes → compras | El rol CAJERO no puede ver compras (IV-07) | Usa ADMIN o CONSULTA |
| «El platillo … no pertenece al menú publicado» al crear un pedido | La fecha del pedido no tiene menú PUBLICADO con ese platillo | Usa 2026-12-01 o publica un menú para la fecha en Menú del día |
| PM-05 responde 503 al registrar receta | PM-01 apagado | Inicia PM-01 (o, solo para pruebas aisladas, `USE_REAL_PM01=false`) |
| La compra no aparece en lotes | La compra está registrada pero no recibida | Abre el detalle y usa «Recibir completa» |
