# IV-02 · Movimientos, lotes y caducidad

Backend NestJS + TypeScript + MySQL 8 · Responsable: Anael Castillo · Proyecto **Cocina económica**
Dependencias del plan: IV-01, BD-02, DA-02.

**Entregable:** servicio de movimientos. Un reintento no duplica consumos y cada movimiento queda vinculado a su origen.

## 1. Qué cubre (según la ficha del módulo)

| Requisito de la ficha | Cómo se cumple |
|---|---|
| Entradas | `POST /api/movimientos/entradas`: cada línea crea un **lote nuevo** y su movimiento `ENTRADA` (recepción de compra o inventario inicial). |
| Salidas | `POST /api/consumos` (preparaciones y ventas, por FEFO), `POST /api/movimientos/mermas` y `POST /api/movimientos/caducidad`. |
| Ajustes | `POST /api/movimientos/ajustes` y conteos físicos (`/api/conteos`) que se aplican como ajuste autorizado. |
| Reglas de caducidad | Un lote vencido **nunca** se consume; las recepciones exigen fecha si el ingrediente controla caducidad; la baja por caducidad saca los vencidos del saldo. |
| Reglas de stock insuficiente | El consumo es **todo o nada**: si algo no alcanza responde 409 con el detalle de lo que falta y no descuenta nada. |
| Historial | `GET /api/movimientos` (kardex con filtros) y `GET /api/movimientos/:id`. |
| Control de duplicados | Encabezado `Idempotency-Key` obligatorio en toda escritura + bloqueo por origen (ver sección 5). |
| Movimiento vinculado a su origen | Cada fila del kardex guarda `origenTipo` + `origenId` (preparación, venta, compra, conteo, folio de merma o ajuste). |

**Funciona independiente:** tiene su propio `main.ts`, módulo, conexión y pruebas. Solo necesita la base de datos unificada (`base-de-datos/`, migraciones 010 a 040) y **no cambia el esquema**. No importa nada de IV-01.

## 2. Puesta en marcha

```bash
cp .env.example .env        # ajustar DB_PASSWORD (y DIAS_POR_VENCER igual que IV-01)
npm install
npm run start:dev           # http://localhost:3000
npm test                    # pruebas (no requieren MySQL)
```

La base se instala con el orden de `base-de-datos/README.md` (migraciones y datos de prueba). Para probar a mano: `docs/pruebas.http` (extensión REST Client de VS Code).

**Integrarlo al proyecto del equipo:** copiar `src/movimientos/` y agregar `MovimientosModule` a `imports` de `AppModule`. El módulo exporta `MovimientosService`, por si BD-01 o BD-03 prefieren pedir consumos dentro del mismo proceso en lugar de HTTP. Si el equipo ya comparte un `MYSQL_POOL`, quitar `mysqlProvider` de `providers` del módulo. Las rutas no chocan con IV-01 (`/api/lotes`, `/api/existencias`, `/api/ingredientes`).

## 3. Reglas comunes a toda escritura

- **Encabezado `Idempotency-Key`** obligatorio (1 a 100 caracteres: letras, números, `. _ - :`). Ejemplos: `prep-60`, `venta-1-bebidas`, `recepcion-compra-3`.
- **`usuarioId` en el cuerpo.** Mientras no exista autenticación (PM-07), se valida que el usuario exista, esté activo y su rol pueda hacer la operación:

| Operación | Roles permitidos |
|---|---|
| Entradas | ADMIN, ALMACEN |
| Consumos | ADMIN, COCINA, CAJERO, ALMACEN |
| Mermas | ADMIN, ALMACEN, COCINA (con autorización de un ADMIN) |
| Baja por caducidad | ADMIN, ALMACEN |
| Ajustes y conteos | ADMIN, ALMACEN (ajustes con autorización de un ADMIN) |

- **Autorización (RN-19):** `autorizadoPor` debe ser un ADMIN activo. Si quien opera ya es ADMIN y no lo manda, se autoriza a sí mismo.
- **Unidades:** el saldo vive en la **unidad base** del ingrediente (`kg`, `l`, `pza`). En consumos y entradas se puede mandar `unidad` (`g`, `ml`…) y se convierte con `unidades.factor_a_base`. Máximo 3 decimales en unidad base. Mermas y ajustes van siempre en la unidad base del lote.
- **Atomicidad:** cada petición es una sola transacción. Los lotes se bloquean (`SELECT … FOR UPDATE`) y el saldo del lote y su movimiento se escriben juntos, así `lotes.saldo = SUM(movimientos.cantidad)` siempre.
- **Respuestas:** las escrituras exitosas responden `201`. Los errores siguen el formato de Nest (`statusCode`, `message`) y, en los de negocio, agregan `codigo`.

## 4. Endpoints

| Método | Ruta | Qué hace |
|---|---|---|
| POST | `/api/movimientos/entradas` | Entradas: crea un lote por línea |
| POST | `/api/consumos` (también `/consumos`) | Salida por FEFO para preparaciones (INT-01) y ventas (INT-06) |
| POST | `/api/movimientos/mermas` | Merma autorizada de un lote |
| POST | `/api/movimientos/caducidad` | Baja de un lote vencido, o de todos los vencidos |
| POST | `/api/movimientos/ajustes` | Ajuste autorizado del saldo de un lote |
| GET | `/api/movimientos` | Historial con filtros |
| GET | `/api/movimientos/:id` | Un movimiento |
| POST | `/api/conteos` | Registrar un conteo físico (no cambia saldos) |
| GET | `/api/conteos` · `/api/conteos/:id` | Consultar conteos (`?estado=`) |
| POST | `/api/conteos/:id/ajustar` | Aplicar las diferencias como ajustes |
| POST | `/api/conteos/:id/descartar` | Descartar un conteo registrado |

### 4.1 Entradas · `POST /api/movimientos/entradas`

```json
{
  "usuarioId": 1,
  "origenTipo": "RECEPCION",
  "origenId": "3",
  "lineas": [
    { "ingredienteId": 10, "cantidad": 5, "costoUnitario": 48 },
    { "ingredienteId": 13, "cantidad": 2, "costoUnitario": 150, "fechaCaducidad": "2026-12-20", "codigo": "LOT-QUE-02" }
  ]
}
```

- `origenTipo`: `RECEPCION` (`origenId` = id de la compra, que debe existir y no estar cancelada) o `INVENTARIO_INICIAL` (`origenId` opcional, por defecto `INICIAL`).
- Cada línea crea un lote nuevo. Si no mandas `codigo`, se genera `LOT-{ingredienteId}-{loteId}`.
- `costoUnitario` es por la unidad enviada; se guarda por unidad base (0.015 por g = 15 por kg).
- Si el ingrediente controla caducidad, `fechaCaducidad` es obligatoria. Una recepción no acepta fechas ya pasadas; el inventario inicial sí.
- Una compra no entra dos veces para el mismo ingrediente (`RECEPCION_DUPLICADA`).

Respuesta:
```json
{ "origenTipo": "RECEPCION", "origenId": "3", "lotes": [15, 16], "movimientos": [25, 26], "detalle": [ { "movimientoId": 25, "loteId": 15, "saldoNuevo": 5, "estadoLote": "UTILIZABLE" } ] }
```

### 4.2 Consumos · `POST /api/consumos`

```json
{
  "usuarioId": 3,
  "origenTipo": "PREPARACION_LOTE",
  "origenId": 60,
  "insumos": [ { "ingredienteId": 4, "cantidad": 1.5 }, { "ingredienteId": 8, "cantidad": 500, "unidad": "g" } ]
}
```

- `origenTipo`: `PREPARACION_LOTE`, `PREPARACION_PEDIDO` o `VENTA`.
- **Orden FEFO:** primero el lote que caduca antes; los que no tienen fecha, al final; desempate por fecha de recepción. Es el mismo orden de IV-01.
- **Solo lotes no vencidos** y con saldo. Un lote que vence hoy todavía se consume.
- Un consumo puede tocar varios lotes (un movimiento por lote, todos con la misma llave).
- Los renglones repetidos del mismo ingrediente se suman.
- Un mismo origen no se consume dos veces aunque cambie la llave (`CONSUMO_DUPLICADO`).

Respuesta `201`:
```json
{ "estado": "CONSUMIDA", "origenTipo": "PREPARACION_LOTE", "origenId": "60", "movimientos": [31, 32], "detalle": [ ... ] }
```

Stock insuficiente `409` (no se descontó nada):
```json
{
  "codigo": "STOCK_INSUFICIENTE",
  "message": "Stock insuficiente: no se descontó nada. Los lotes vencidos no cuentan como disponibles.",
  "faltantes": [ { "ingredienteId": 13, "ingrediente": "Queso amarillo", "unidad": "kg", "requerido": 1.5, "disponible": 1.2, "faltante": 0.3, "vencidoNoUtilizable": 0.5 } ]
}
```
BD-01 decide qué hacer con la preparación (`REQUIERE_DECISION` o `EN_ESPERA`); este módulo solo informa.

### 4.3 Mermas · `POST /api/movimientos/mermas`

```json
{ "usuarioId": 3, "autorizadoPor": 1, "loteId": 14, "cantidad": 2, "motivo": "Latas golpeadas" }
```
`motivo` obligatorio. Si la cantidad excede el saldo del lote: `409 STOCK_INSUFICIENTE`. El origen se genera como `M-AAAAMMDD-NNNN` (o lo manda `origenId`).

### 4.4 Baja por caducidad · `POST /api/movimientos/caducidad`

```json
{ "usuarioId": 1, "loteId": 7 }
```
- Con `loteId`: el lote debe estar vencido y con saldo; se baja todo su saldo (`409` si aún no vence).
- Sin `loteId`: da de baja todos los lotes vencidos con saldo. Si no hay ninguno, responde `lotesDadosDeBaja: 0`.
- Origen `C-AAAAMMDD`; motivo por defecto "Baja por caducidad (venció el AAAA-MM-DD)".

### 4.5 Ajustes · `POST /api/movimientos/ajustes`

```json
{ "usuarioId": 1, "loteId": 3, "saldoReal": 5.9, "motivo": "Conteo de cierre" }
```
Manda **exactamente uno**: `saldoReal` (lo que hay; el sistema calcula la diferencia) o `diferencia` (lo que sube o baja, con signo). Un ajuste que no cambia nada se rechaza. Origen `A-AAAAMMDD-NNNN`.

### 4.6 Conteos

1. `POST /api/conteos` con `lineas: [{ "loteId": 2, "cantidadContada": 7.9 }]`: guarda el saldo del sistema y la diferencia. No toca saldos.
2. `POST /api/conteos/:id/ajustar` con `autorizadoPor`: crea un `AJUSTE` por cada línea con diferencia (origen `CONTEO`, `origenId` = id del conteo) y lo marca `AJUSTADO`.
3. `POST /api/conteos/:id/descartar` con `usuarioId`: lo marca `DESCARTADO`.

Se aplica la **diferencia** que se midió, no se fuerza el saldo contado, para no borrar los consumos hechos entre el conteo y el ajuste.

### 4.7 Historial · `GET /api/movimientos`

Filtros: `ingredienteId`, `loteId`, `usuarioId`, `tipo` (`ENTRADA|CONSUMO|MERMA|CADUCIDAD|AJUSTE`), `origenTipo`, `origenId`, `desde`, `hasta` (YYYY-MM-DD, ambos incluyen el día), `orden` (`asc|desc`, por defecto `desc`), `limite` (1 a 200, por defecto 50), `desplazamiento`.

```
GET /api/movimientos?origenTipo=PREPARACION_LOTE&origenId=60       qué descontó la preparación 60
GET /api/movimientos?loteId=2&orden=asc                            kardex del lote con saldo corrido
```
Devuelve `{ total, limite, desplazamiento, datos: [...] }`; cada fila trae lote, ingrediente, cantidad con signo, saldo anterior y nuevo, origen, motivo, quién opera y quién autoriza.

## 5. Control de duplicados

Tres capas, de afuera hacia adentro:

1. **`Idempotency-Key` con respuesta guardada** (`idempotency_keys`). Reintento con la misma llave y el mismo cuerpo: devuelve la **misma respuesta** con el encabezado `Idempotency-Replayed: true` y no toca el inventario. Misma llave con otro cuerpo: `409 IDEMPOTENCY_KEY_REUTILIZADA`.
2. **Bloqueo por origen:** un origen de consumo (`PREPARACION_LOTE 60`) o una compra recibida (compra + ingrediente) no se registra dos veces aunque venga otra llave.
3. **Base de datos:** `UNIQUE (idempotency_key, lote_id)` en el kardex.

Peticiones simultáneas con la misma llave: la segunda espera a la primera y recibe su respuesta. Las respuestas de error no se guardan: si falló por falta de stock, se puede reintentar con la misma llave cuando entre mercancía. El navegador necesita leer `Idempotency-Replayed`; `main.ts` ya lo expone por CORS.

## 6. Integración con los otros módulos

| Módulo | Qué llama | Llave |
|---|---|---|
| BD-01 · preparaciones (INT-01) | `POST /api/consumos` con `PREPARACION_LOTE` o `PREPARACION_PEDIDO`, cantidades ya en unidad base | `prep-{id}` (la misma que guarda en `preparaciones.idempotency_key`) |
| BD-03 · ventas (INT-06) | `POST /api/consumos` con `VENTA` y los platillos con `ingrediente_id` | `venta-{id}-bebidas` |
| IV-03 · recepción de compras | `POST /api/movimientos/entradas` con `RECEPCION`, solo la cantidad **aceptada** | `recepcion-compra-{id}` |
| IV-01 · existencias | Solo lee `lotes`. Este módulo mantiene `lotes.saldo` y `lotes.estado` al día en cada movimiento | — |

El `estado` guardado en `lotes` se recalcula en cada movimiento. Para decidir si un lote se puede consumir se usa siempre la fecha (no el estado guardado), así un lote que venció durante la noche ya no se consume aunque su estado siga `POR_VENCER`.

## 7. Reglas pendientes de confirmar con el cliente (DA-02)

Mientras no haya decisión registrada, el código asume lo mismo que IV-01:

| Tema | Supuesto actual | Dónde cambiarlo |
|---|---|---|
| Lote vencido | `fecha_caducidad < hoy` (el día de la fecha todavía sirve) | `estadoCalculado` y `lotesParaConsumo` |
| Por vencer | caduca dentro de `DIAS_POR_VENCER` días (3) | variable de entorno |
| Lotes sin fecha | nunca vencen | `reglas.ts` |
| Stock insuficiente | se rechaza todo el consumo, sin descuento parcial | `registrarConsumo` |
| Quién autoriza mermas y ajustes | un ADMIN activo | `resolverAutorizador` |
| Recepción de lote ya vencido | se rechaza (el inventario inicial sí lo permite) | `registrarEntradas` |
| Fecha de "hoy" | hora local del servidor | `hoyLocal` |

## 8. Estructura

```
modulo-IV-02/
├── src/
│   ├── main.ts · app.module.ts
│   ├── database/mysql.provider.ts
│   └── movimientos/
│       ├── reglas.ts               estado del lote, FEFO, conversión de unidades (puro)
│       ├── validacion.ts           validación de cuerpos y encabezados
│       ├── idempotencia.ts         Idempotency-Key con respuesta guardada
│       ├── repositorio.ts          SQL: lotes con bloqueo, usuarios, kardex
│       ├── movimientos.service.ts  entradas, consumos, mermas, caducidad, ajustes, conteos
│       ├── *.router.ts             controladores (movimientos, consumos, conteos)
│       └── *.spec.ts               pruebas
└── docs/pruebas.http               escenarios manuales con los datos de prueba
```

## 9. Pruebas

`npm test` ejecuta 64 pruebas. Las del servicio usan una base de datos simulada en memoria que aplica los mismos `CHECK` y `UNIQUE` de la migración 040 y hace rollback real, y cubren: FEFO entre lotes, vencidos excluidos, todo o nada, reintento con la misma llave, llave reutilizada, origen duplicado, recepciones duplicadas, conversión de unidades, autorizaciones, conteos y que `saldo = suma de movimientos`.

Para validar contra MySQL real: cargar la BD, ejecutar `docs/pruebas.http` y al final `base-de-datos/datos_prueba/verificacion.sql`, que debe devolver 0 filas en cada consulta.

## 10. Pendiente fuera de este módulo

- Autenticación y roles (PM-07): hoy el usuario viaja en el cuerpo.
- Tarea programada que marque como `VENCIDO` los lotes cada noche (el consumo ya no depende de ella).
- Devoluciones de consumos (reversa de una preparación cancelada): no está en la ficha de IV-02.
