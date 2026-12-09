# IV-01 · Catálogo y listado de inventario

Backend NestJS + TypeScript + MySQL 8 · Responsable: Nadia Kalita García Valenzuela
Esquema: `base-de-datos/` (migraciones 020 y 040, datos de prueba 020). Este módulo **solo lee** lotes: las entradas y salidas son de IV-02 y las recepciones de IV-03.

**Entregable:** API de inventario. La consulta muestra saldos y distingue los lotes vencidos de los utilizables.

## Endpoints

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/unidades` | Catálogo de unidades de medida (kg, g, l, ml, pza) con su factor a unidad base |
| POST | `/api/ingredientes` | Registrar ingrediente |
| GET | `/api/ingredientes` | Listar (`?activo=`, `?esBebida=`, `?q=`) |
| GET | `/api/ingredientes/:id` | Consultar uno |
| PATCH | `/api/ingredientes/:id` | Editar nombre, unidad base, caducidad, mínimo, bebida |
| PATCH | `/api/ingredientes/:id/estado` | Activar o desactivar (no se borran) |
| GET | `/api/existencias` | Saldo por ingrediente (`?bajoMinimo=true`, `?conVencidos=true`, `?soloActivos=false`, `?q=`) |
| GET | `/api/existencias/:ingredienteId` | Saldo del ingrediente + detalle por lote en orden FEFO |
| GET | `/api/lotes` | Lotes (`?ingredienteId=`, `?estado=`, `?incluirAgotados=true`) en orden FEFO |
| GET | `/api/lotes/:id` | Un lote |

### Ejemplos

`POST /api/ingredientes`
```json
{ "nombre": "Harina de trigo", "unidadBase": "kg", "controlaCaducidad": true, "existenciaMinima": 5 }
```

`GET /api/existencias/13` (queso amarillo, con datos de prueba, el 01-dic-2026)
```json
{
  "ingredienteId": 13, "ingrediente": "Queso amarillo", "unidad": "kg",
  "utilizable": 1.2, "porVencer": 1.2, "vencido": 0.5, "totalFisico": 1.7,
  "lotesUtilizables": 1, "lotesVencidos": 1, "proximaCaducidad": "2026-12-01",
  "existenciaMinima": 1, "bajoMinimo": false,
  "lotes": [
    { "id": 7, "codigo": "LOT-QUE-00", "fechaCaducidad": "2026-11-28", "saldo": 0.5, "estado": "VENCIDO",     "utilizable": false },
    { "id": 6, "codigo": "LOT-QUE-01", "fechaCaducidad": "2026-12-01", "saldo": 1.2, "estado": "POR_VENCER", "utilizable": true }
  ]
}
```

## Reglas aplicadas

- Los saldos van en la **unidad base** del ingrediente (`kg`, `l`, `pza`). `unidadBase` solo acepta esas tres; `g` y `ml` existen en `unidades` para recetas y compras.
- **El estado del lote se calcula en cada consulta** (`estado`), no se lee de `lotes.estado`. `estadoRegistrado` devuelve el valor guardado para que se vea si quedó desactualizado.
- `utilizable` en existencias **no incluye lotes vencidos**; `vencido` los muestra aparte y `totalFisico` es la suma.
- `bajoMinimo` compara el saldo utilizable con `existencia_minima`.
- Orden FEFO: caduca antes → primero; lotes sin fecha, al final. IV-02 debe consumir en este mismo orden.
- Un ingrediente no se borra (lo referencian recetas y movimientos): se desactiva.
- No se puede cambiar `unidadBase` si el ingrediente ya tiene lotes en otra unidad.

## Reglas pendientes de confirmar con el cliente (DA-02)

Mientras no haya decisión registrada, el código asume:

| Tema | Supuesto actual | Dónde cambiarlo |
|---|---|---|
| Lote vencido | `fecha_caducidad < hoy` (el día de la fecha todavía sirve) | `src/inventario/lotes.sql.ts` |
| Por vencer | caduca dentro de 3 días | variable `DIAS_POR_VENCER` |
| Lotes sin fecha | siempre utilizables | `lotes.sql.ts` |

Coordinar con **IV-02** que use la misma definición de vencido al bloquear consumos.

## Puesta en marcha

```bash
cp .env.example .env        # ajustar DB_PASSWORD
npm install
npm run start:dev           # http://localhost:3000
npm test
```

La base de datos se instala con el orden de `base-de-datos/README.md`. Para integrarlo al proyecto del equipo, copia `src/inventario/` y agrega `InventarioModule` a `imports` de `AppModule` (usa el mismo `MYSQL_POOL` que BD-03).

## Pendiente fuera de este módulo

- Autenticación y roles (PM-07): las rutas de escritura de ingredientes deberían exigir ADMIN o ALMACEN.
- Entradas, salidas y ajustes: IV-02. Recepción de compras: IV-03.
