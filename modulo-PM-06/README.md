# Módulo PM-06 — Preparación y consumo

Microservicio backend con **NestJS** y **TypeScript** (SOA) para **Cocina Económica**. Responsable: Jesus Ramon Mata.
Registra la producción de un platillo en porciones, calcula los insumos con **PM-05** y le pide a **IV-02** el descuento de inventario.

## Reglas de negocio
* **Un registro válido descuenta una sola vez.** Cada registro lleva una `referencia` única (ej. `PED-120-PLT-1`). Si se repite, se devuelve el registro existente (`200`, `yaRegistrada: true`). Además, a IV-02 se le manda `Idempotency-Key: prep-{id}` y `origenId = id`, así que aunque PM-06 reintente, IV-02 no duplica el consumo.
* **Un faltante devuelve un error visible.** Si el inventario no alcanza, responde `409` con `codigo: "STOCK_INSUFICIENTE"` y la lista de `faltantes` (mismo formato que IV-02). No se descuenta nada y no queda registro.
* **Momento acordado con el cliente (`momento`)** — pendiente de confirmar con DA-02:
  * `INMEDIATO` (default): descuenta al registrar.
  * `AL_ENTREGAR`: queda `PENDIENTE` y se descuenta con `POST /api/preparaciones/:id/descontar`.
* Si IV-02 no responde, el registro queda `PENDIENTE`; al reintentar con la misma `referencia` se completa el descuento sin duplicarlo.
* Las cantidades se mandan a IV-02 en unidad base (`kg`, `l`, `pza`) con máximo 3 decimales (regla de IV-02); se redondea hacia arriba.

## Flujo de `POST /api/preparaciones`
1. Busca la `referencia` (si existe, devuelve el registro).
2. PM-05: `GET /api/recetas/platillo/:id/calcular?porciones=N`.
3. Guarda el registro (para tener su `id`).
4. Si `momento = INMEDIATO`: IV-02 `POST /api/consumos` con `Idempotency-Key: prep-{id}`, `usuarioId`, `origenTipo` (`PREPARACION_LOTE` por defecto), `origenId` e `insumos`. Si responde `STOCK_INSUFICIENTE`, se borra el registro y se devuelve el error.

## Instalación
```bash
cd modulo-PM-06
npm install
cp .env.example .env
npm run start:dev      # http://localhost:3006/api
```
Interruptores en `.env`: `USE_REAL_PM05`, `USE_REAL_IV02`, `USE_REAL_DB` (`false` = simulador en memoria).
Con simuladores se usan los **datos de prueba de BD-01** (`prueba_datos.sql`): platillo `10` (Tacos al pastor, rinde 40) y `11` (Hamburguesa sencilla, rinde 30); las bebidas (13, 21) responden 400 por RN-15 y los demás platillos 404 (sin receta). Existencias chicas a propósito: alcanza para un lote de 40 tacos, el segundo da `STOCK_INSUFICIENTE`.
Usuarios de prueba de BD-03: `1` Propietaria, `2` Caja 1, `3` Cocina 1, `4` Almacén 1 (**inactivo**: sirve para probar el rechazo de IV-02 en modo real).
IV-02 corre por defecto en el puerto 3000 (igual que IV-01): si corren en la misma PC, cambien uno y ajusten `IV02_BASE_URL`.

## Endpoints (`/api/preparaciones`)
| Método | Ruta | Descripción |
| :-- | :-- | :-- |
| POST | `/api/preparaciones` | Registra producción y descuenta (según `momento`) |
| GET | `/api/preparaciones` | Lista registros |
| GET | `/api/preparaciones/:id` | Detalle |
| POST | `/api/preparaciones/:id/descontar` | Body `{ "usuarioId": 3 }`. Descuenta un registro `PENDIENTE` |

```json
{ "referencia": "PED-120-PLT-1", "usuarioId": 3, "platilloId": 10, "porciones": 40, "momento": "INMEDIATO" }
```
`usuarioId`: IV-02 valida que exista, esté activo y su rol sea ADMIN, COCINA, CAJERO o ALMACEN (hasta que PM-07 entregue autenticación). `referencia` solo admite letras, números y `. _ - :`.

Error por faltante (`409`):
```json
{ "statusCode": 409, "codigo": "STOCK_INSUFICIENTE", "error": "Inventario insuficiente",
  "message": "Stock insuficiente: no se descontó nada. Los lotes vencidos no cuentan como disponibles.",
  "faltantes": [{ "ingredienteId": 13, "ingrediente": "Queso amarillo", "unidad": "kg", "requerido": 1.5, "disponible": 1.2, "faltante": 0.3, "vencidoNoUtilizable": 0.5 }] }
```
Otros rechazos de IV-02 (usuario inválido, rol sin permiso, etc.) salen como `502` con el mensaje de IV-02; si no responde, `503`.

## Pendientes con otros módulos
* **BD-01:** ya define una tabla `preparaciones` en `base-de-datos/`. PM-06 usa tablas propias `pm06_preparaciones` y `pm06_preparacion_insumos` (solo con `USE_REAL_DB=true`) para no chocar. Cuando BD-01 confirme su esquema, se adapta el repositorio.
* **DA-02:** confirmar el momento del descuento y qué pasa con cancelaciones. IV-02 aún no tiene reversa de consumos, así que PM-06 tampoco.
* **PM-07:** cuando haya autenticación, `usuarioId` saldrá del token y no del cuerpo.

## Estructura
```text
modulo-PM-06/
├── src/
│   ├── database/mysql.provider.ts
│   ├── preparaciones/
│   │   ├── dto/ (create-preparacion, descontar-preparacion)
│   │   ├── errors/insumos-insuficientes.exception.ts
│   │   ├── interfaces/ (contratos SOA y modelos)
│   │   ├── providers/ (gateways HTTP, simuladores, repos memoria/MySQL)
│   │   ├── preparaciones.controller.ts
│   │   ├── preparaciones.module.ts
│   │   └── preparaciones.service.ts
│   ├── app.module.ts
│   └── main.ts
├── .env.example
├── package.json
└── README.md
```
