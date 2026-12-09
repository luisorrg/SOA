# PM-04 Estados de pedidos

Servicio en NestJS y TypeScript que controla los estados del pedido, sus cancelaciones y el historial de cambios.

**Entregable:** API de estados. Una transición válida queda registrada y una inválida se rechaza.
Lo comprueban las pruebas de `test/estados-pedido.e2e-spec.ts`.

**Fecha de entrega:** 7 de diciembre de 2026.

## Cómo correrlo

Desde la carpeta del proyecto:

```bash
npm install
npm run start:dev    # API en http://localhost:3000
npm test             # pruebas unitarias
npm run test:e2e     # pruebas de la API completa
```

Mientras no hay base de datos, el servicio usa pedidos de ejemplo en memoria que se reinician cada vez que arranca:

- Pedidos 1 y 2 en REGISTRADO
- Pedido 3 en EN_PREPARACION
- Pedido 4 en LISTO
- Pedido 5 en ENTREGADO
- Pedido 6 en CANCELADO

Para probar a mano, abre `docs/pruebas-manuales.http` con la extensión REST Client de VS Code.

## Estados

REGISTRADO, EN_PREPARACION, LISTO, ENTREGADO y CANCELADO. Los dos últimos son finales.
Las reglas completas (quién puede hacer cada cambio y cuándo se pide motivo) están en `docs/reglas-para-DA-02.md`.

## API

Mientras se integra PM-07, todas las rutas piden dos encabezados: `x-usuario-id` (número) y `x-usuario-rol` (ADMINISTRACION, CAJA o COCINA).

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/pedidos/estados/catalogo` | Estados y transiciones posibles |
| GET | `/pedidos/:id/estado` | Estado actual y acciones que el usuario puede hacer |
| PATCH | `/pedidos/:id/estado` | Cambiar el estado |
| POST | `/pedidos/:id/cancelacion` | Cancelar con motivo |
| GET | `/pedidos/:id/historial` | Historial de cambios, del más antiguo al más reciente |

Ejemplo de cuerpo para cambiar el estado:

```json
{ "estado": "LISTO", "motivo": "opcional", "claveIdempotencia": "opcional" }
```

`motivo` es obligatorio solo al cancelar. `claveIdempotencia` evita registrar dos veces la misma acción si el usuario da doble clic: si se repite la misma clave, se devuelve el resultado original con `repetido: true`. Cada acción nueva debe llevar una clave nueva.

### Errores

Todos los errores responden con el mismo formato: `{ codigo, mensaje, detalles }`.

| HTTP | Código | Cuándo |
| --- | --- | --- |
| 400 | `SOLICITUD_INVALIDA` | Datos inválidos, por ejemplo un estado que no existe |
| 400 | `MOTIVO_REQUERIDO` | Cancelación sin motivo |
| 401 | `NO_AUTENTICADO` | Faltan los encabezados de usuario |
| 403 | `ROL_NO_AUTORIZADO` | El rol no tiene permiso para ese cambio |
| 404 | `PEDIDO_NO_ENCONTRADO` | El pedido no existe |
| 409 | `CONFLICTO_DE_ESTADO` | Otro usuario cambió el pedido al mismo tiempo |
| 422 | `TRANSICION_INVALIDA` | El cambio no está permitido desde el estado actual |
| 422 | `CLAVE_IDEMPOTENCIA_REUTILIZADA` | Se usó la misma clave para otra acción |

## Estructura

```
src/estados-pedido/
  dominio/            reglas: estados, transiciones y errores
  puertos/            contratos con otros equipos (base de datos y eventos)
  infraestructura/    implementación temporal en memoria
  auth/               identidad provisional hasta PM-07
  dto/                validación de datos de entrada
database/             propuesta de tablas para BD-01
docs/                 reglas para DA-02 y pruebas manuales
```
## Integración (diciembre 2026)

- Puerto 3005 (`.env`); CORS para `http://localhost:5173` y `http://127.0.0.1:5173`.
- Con `USE_REAL_DB=true` (por defecto) los estados se leen y escriben en las tablas `pedidos` y `pedidos_historial` de `cocina_economica` (`src/estados-pedido/infraestructura/mysql`). En la base el estado inicial se llama `PENDIENTE`; PM-04 lo expone como `REGISTRADO`.
- `x-usuario-rol` acepta también los roles de PM-07: `ADMIN` (= ADMINISTRACION), `CAJERO` (= CAJA) y `COCINA`. `x-usuario-id` debe existir en `usuarios`.
- Con `USE_REAL_DB=false` se usan los pedidos de ejemplo en memoria (lo hacen las pruebas e2e).
