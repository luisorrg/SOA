# IV-03 · Compras y recepción

Microservicio NestJS del sistema de cocina económica. Registra **proveedores, compras y partidas**, y confirma la **recepción** de una compra creando lotes y existencias a través de **IV-02**, conservando costo y fecha de caducidad.

- Autor: Zayas Maldonado Alan
- Módulo: IV-03 · Backend · Inventario y ventas
- Depende de: **IV-02** (movimientos y lotes) y **BD-02** (esquema de compras)
- Puerto por defecto: `3002`

## 1. Requisitos

- Node.js 22 o superior.
- MySQL 8.0.16+ o MariaDB 10.5+ (se usan `CHECK` constraints).
- La base `cocina_economica` con las migraciones `010`–`090` y, para pruebas, los datos de `datos_prueba/`.
- IV-02 corriendo y apuntando a la **misma base** (por defecto `http://localhost:3000`).

Las migraciones y datos de prueba viven en:

```text
modulos-IV-04-IV-05-IV-07/database/migraciones/   # 010 ... 090
modulos-IV-04-IV-05-IV-07/database/datos_prueba/  # 010 ... 040
```

## 2. Puesta en marcha

```bash
cd modulo-IV-03
cp .env.example .env
# edita .env con tu DB_PASSWORD y, si hace falta, IV02_URL

npm install --legacy-peer-deps   # o: npm ci
npm run start:dev
```

> En este entorno `npm install` a secas falla con `Cannot read properties of null (reading 'edgesOut')` por la resolución de peers de vitest/vite. Usa `--legacy-peer-deps` o el `package-lock.json` con `npm ci`.

Carga de la base (ejemplo local):

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS cocina_economica CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
for f in modulos-IV-04-IV-05-IV-07/database/migraciones/*.sql; do
  mysql -u root -p cocina_economica < "$f"
done
for f in modulos-IV-04-IV-05-IV-07/database/datos_prueba/0*.sql; do
  mysql -u root -p cocina_economica < "$f"
done
```

Variables de `.env`:

| Variable | Uso |
|---|---|
| `PORT` | Puerto de IV-03 (3002) |
| `CORS_ORIGIN` | Origen(es) permitidos, separados por coma |
| `IV02_URL` | Base de IV-02 (3000) |
| `IV02_TIMEOUT_MS` | Timeout de la llamada a IV-02 (5000) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Conexión MySQL |
| `DB_SSL` | `true` para servidores que exigen TLS |
| `DIAS_POR_VENCER` | Informativo; IV-02 es quien decide el estado del lote |

## 3. Endpoints

| Método | Ruta | `Idempotency-Key` | Descripción |
|---|---|---|---|
| POST | `/api/proveedores` | Sí | Crear proveedor |
| GET | `/api/proveedores` | No | Listar (`activo`, `q`, `pagina`, `limite`) |
| GET | `/api/proveedores/:id` | No | Detalle |
| PATCH | `/api/proveedores/:id` | No | Editar `nombre`, `telefono`, `direccion` |
| PATCH | `/api/proveedores/:id/estado` | No | `{ "activo": boolean }` |
| POST | `/api/compras` | Sí | Crear compra + partidas |
| GET | `/api/compras` | No | Listar (`desde`, `hasta`, `proveedorId`, `estado`, paginación, orden) |
| GET | `/api/compras/:id` | No | Detalle + partidas + lotes |
| POST | `/api/compras/:id/cancelar` | No | Cancelar solo en `REGISTRADA` |
| POST | `/api/compras/:id/recepcion` | Sí | Confirmar recepción total o parcial |

### 3.1 Proveedores

```http
POST /api/proveedores
Idempotency-Key: prov-2026-12-04-01
Content-Type: application/json

{
  "nombre": "Abarrotes La Esquina",
  "telefono": "5551234567",
  "direccion": "Calle 1 #23"
}
```

```json
{
  "id": 6,
  "nombre": "Abarrotes La Esquina",
  "telefono": "5551234567",
  "direccion": "Calle 1 #23",
  "activo": true
}
```

`GET /api/proveedores?activo=true&q=aba&pagina=1&limite=20` devuelve `{ datos, pagina, limite, total }`.

`PATCH /api/proveedores/:id` acepta uno o más de `nombre`, `telefono`, `direccion`; `null` limpia teléfono/dirección. `PATCH /api/proveedores/:id/estado` recibe `{ "activo": false }`; no se borra el proveedor.

### 3.2 Compras

```http
POST /api/compras
Idempotency-Key: compra-2026-12-04-01
Content-Type: application/json

{
  "proveedorId": 3,
  "fecha": "2026-12-04",
  "notaFolio": "NOT-1001",
  "usuarioId": 1,
  "partidas": [
    { "ingredienteId": 10, "cantidad": "5", "unidad": "l", "costoUnitario": "48.00" },
    { "ingredienteId": 13, "cantidad": "2", "unidad": "kg", "costoUnitario": "150.00" }
  ]
}
```

- `fecha` es obligatoria (`YYYY-MM-DD`); `notaFolio` es opcional y único por proveedor.
- `unidad` debe ser compatible con la magnitud del ingrediente (`kg`/`g`, `l`/`ml`, `pza`).
- `cantidad` admite hasta 3 decimales; `costoUnitario` hasta 2. El total lo calcula el servidor.
- `usuarioId` debe existir y estar activo; se guarda en `compras.registrado_por`.

Respuesta (detalle):

```json
{
  "id": 4,
  "proveedorId": 3,
  "proveedor": "Abarrotes y Lácteos Del Valle",
  "fecha": "2026-12-04",
  "notaFolio": "NOT-1001",
  "estado": "REGISTRADA",
  "total": "540.00",
  "totalRecibido": null,
  "recibidaEn": null,
  "registradoPor": 1,
  "recibidoPor": null,
  "partidas": [
    {
      "id": 7,
      "ingredienteId": 10,
      "ingrediente": "Aceite",
      "unidad": "l",
      "cantidad": "5.000",
      "costoUnitario": "48.00",
      "cantidadAceptada": null,
      "cantidadRechazada": null,
      "motivoRechazo": null
    }
  ],
  "lotes": []
}
```

`GET /api/compras` devuelve `{ datos, pagina, limite, total }`; cada fila incluye `totalPartidas`. `GET /api/compras/:id` incluye `lotes` (vacío hasta recibir). Los importes y cantidades se devuelven como strings para no perder precisión; las fechas como `YYYY-MM-DD` y los timestamps como string de MySQL (hora local del servidor).

`POST /api/compras/:id/cancelar` recibe `{ "usuarioId": 1 }`. Solo aplica a compras `REGISTRADA` y sin lotes. El `usuarioId` se valida, pero el esquema no tiene columna `cancelado_por`, así que no se persiste.

### 3.3 Recepción

```http
POST /api/compras/4/recepcion
Idempotency-Key: recepcion-compra-4
Content-Type: application/json

{
  "usuarioId": 1,
  "lineas": [
    { "partidaId": 7, "cantidadAceptada": "5", "cantidadRechazada": "0" },
    {
      "partidaId": 8,
      "cantidadAceptada": "1.8",
      "cantidadRechazada": "0.2",
      "motivoRechazo": "2 piezas magulladas",
      "fechaCaducidad": "2026-12-18",
      "codigoLote": "LOT-QUE-IV03-01"
    }
  ]
}
```

Reglas:

- Debe venir **exactamente una línea por cada partida** de la compra, aunque la aceptada sea 0.
- `cantidadAceptada + cantidadRechazada` debe dar exactamente la cantidad comprada.
- Si hay rechazo, `motivoRechazo` es obligatorio; si no hay rechazo, no debe enviarse.
- `fechaCaducidad` es obligatoria cuando el ingrediente tiene `controla_caducidad = 1` y se acepta cantidad; no aplica a los demás y no puede estar en el pasado.
- Debe aceptarse al menos una unidad en alguna partida.
- Solo las líneas con aceptada > 0 se envían a IV-02. IV-02 crea un lote y un movimiento `ENTRADA` por línea, con `compra_id` y costo convertido a unidad base.
- La compra queda `RECIBIDA` si todo se aceptó, o `RECIBIDA_PARCIAL` si hubo rechazo. `totalRecibido`, `recibidaEn` y `recibidoPor` se actualizan una sola vez.

La respuesta es el detalle de la compra con `lotes`:

```json
{
  "id": 4,
  "estado": "RECIBIDA_PARCIAL",
  "total": "540.00",
  "totalRecibido": "486.00",
  "recibidaEn": "2026-12-04 10:45:00.000",
  "recibidoPor": 1,
  "partidas": [],
  "lotes": [
    {
      "id": 15,
      "codigo": "LOT-QUE-IV03-01",
      "fechaCaducidad": "2026-12-18",
      "saldo": "1.800",
      "unidad": "kg",
      "costoUnitarioBase": "150.00",
      "estado": "UTILIZABLE",
      "recibidoEn": "2026-12-04 10:45:00.000"
    }
  ]
}
```

> En los lotes, `costoUnitarioBase` es el costo por unidad base (kg/l/pza); en las partidas, `costoUnitario` es el costo por la unidad comprada.

## 4. Idempotencia

- `POST /api/proveedores`, `POST /api/compras` y `POST /api/compras/:id/recepcion` exigen `Idempotency-Key` (1–100 caracteres: letras, números, `.`, `_`, `:`, `-`).
- Misma llave + mismo cuerpo normalizado: se devuelve la respuesta guardada y `Idempotency-Replayed: true`, sin repetir el efecto.
- Misma llave + cuerpo distinto: `409 IDEMPOTENCY_KEY_REUTILIZADA`.
- La recepción usa además un lock de asesoría de MySQL (`GET_LOCK('iv03:recepcion:{id}', 10)`) para serializar recepción y cancelación de la misma compra. Si no lo obtiene en 10 s: `409 RECEPCION_EN_CURSO`.
- La transacción local se abre **después** de llamar a IV-02. Así se evita mantener un `FOR UPDATE` sobre `compras` mientras IV-02 inserta en `lotes` (la FK `compra_id` necesitaría un lock compartido sobre la fila padre y se produciría un deadlock/timeout).
- La llave local se guarda con la operación `RECEPCION_COMPRA`; IV-02 usa la misma llave con la operación `RECEPCION`, por lo que no chocan en `idempotency_keys`.

## 5. Errores

Formato: `{ "codigo": "...", "message": "..." }`.

| Código | HTTP | Cuándo |
|---|---|---|
| `PROVEEDOR_NO_EXISTE` / `PROVEEDOR_INACTIVO` | 400 | Compra con proveedor inexistente o inactivo |
| `INGREDIENTE_NO_EXISTE` / `INGREDIENTE_INACTIVO` | 400 | Partida con ingrediente inválido |
| `INGREDIENTE_DUPLICADO` | 400 | Ingrediente repetido en la compra |
| `UNIDAD_NO_EXISTE` / `UNIDAD_INCOMPATIBLE` | 400 | Unidad desconocida o de otra magnitud |
| `MONTO_INVALIDO` | 400 | Total fuera de `DECIMAL(10,2)` |
| `NOTA_FOLIO_DUPLICADA` | 409 | Mismo proveedor + `notaFolio` |
| `COMPRA_NO_ENCONTRADA` | 404 | Compra inexistente |
| `COMPRA_YA_RECIBIDA` | 409 | La compra ya está `RECIBIDA`/`RECIBIDA_PARCIAL` |
| `COMPRA_NO_RECIBIBLE` | 409 | Estado distinto de `REGISTRADA` |
| `COMPRA_YA_CANCELADA` / `COMPRA_NO_CANCELABLE` | 409 | Cancelación inválida |
| `COMPRA_CON_LOTES` | 409 | Cancelar una compra con lotes |
| `PARTIDA_NO_PERTENECE` / `PARTIDA_DUPLICADA` | 400 | Línea de recepción inválida |
| `PARTIDAS_INCOMPLETAS` | 400 | Falta una línea por partida |
| `CANTIDAD_NO_CUADRA` | 400 | Aceptada + rechazada ≠ comprada |
| `MOTIVO_RECHAZO_REQUERIDO` / `MOTIVO_SIN_RECHAZO` | 400 | Motivo mal usado |
| `FECHA_CADUCIDAD_REQUERIDA` / `FECHA_CADUCIDAD_NO_APLICA` / `FECHA_CADUCIDAD_PASADA` | 400 | Caducidad inválida |
| `SIN_CANTIDAD_ACEPTADA` | 400 | Todo rechazado |
| `IDEMPOTENCY_KEY_REUTILIZADA` | 409 | Llave con otro cuerpo |
| `OPERACION_EN_CURSO` | 409 | Llave reservada sin respuesta |
| `RECEPCION_EN_CURSO` | 409 | No se pudo tomar el lock de la compra |
| `IV02_NO_DISPONIBLE` | 502 | IV-02 caído, timeout o error 5xx |

Los errores de validación de campos usan `DATOS_INVALIDOS`, `CAMPO_REQUERIDO`, `CANTIDAD_INVALIDA`, `MONTO_INVALIDO`, etc., con HTTP 400.

## 6. Pruebas

```bash
npm test          # 65 tests unitarios, sin base de datos
npm run build     # compila a dist/
npm run lint      # oxlint --type-aware
```

Las pruebas cubren parseo, reglas de compra/recepción, alta/listado/detalle/cancelación y la orquestación de recepción con IV-02 simulado. El flujo HTTP manual está en [`docs/pruebas.http`](docs/pruebas.http) y requiere MySQL + IV-02.

## 7. Estructura

```text
src/
  main.ts
  app.module.ts
  database/        # pool MySQL (MYSQL_POOL)
  comun/           # idempotencia, locks, errores, validación, unidades
  iv02/            # cliente HTTP de IV-02
  proveedores/     # CRUD de proveedores
  compras/         # compras, partidas, recepción y cancelación
```

## 8. Fuera de alcance (esta versión)

- Editar compras o partidas después de crearlas.
- Recepciones múltiples en el tiempo para una misma compra.
- Administrar la relación `proveedor_ingredientes`.
- Borrado físico de proveedores/compras.
- JWT/roles (se usa `usuarioId` en el cuerpo; IV-02 valida el usuario).
- Swagger y frontend.
