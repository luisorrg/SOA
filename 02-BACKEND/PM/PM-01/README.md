# PM-01 · Catálogo de platillos

Servicio REST independiente para **registrar, editar, consultar, desactivar y reactivar platillos**, con control de **precio** y **disponibilidad**. Forma parte del sistema SOA de **Cocina económica** y comparte el esquema unificado de `03-BASE-DE-DATOS/CANONICA-PROPUESTA` (migración `050_bd01_platillos.sql`).

**NestJS 12 · TypeScript (ESM) · MySQL 8 · Vitest**

---

## 1. Responsabilidad

| Operación | Método y ruta |
|---|---|
| Registrar platillo | `POST /api/platillos` |
| Listar / consultar catálogo | `GET /api/platillos` |
| Consultar un platillo | `GET /api/platillos/:id` |
| Editar platillo (precio y disponibilidad incluidos) | `PUT /api/platillos/:id` |
| Marcar disponible / agotado | `PATCH /api/platillos/:id/disponibilidad` |
| Desactivar (borrado lógico) | `PATCH /api/platillos/:id/desactivar` |
| Reactivar | `PATCH /api/platillos/:id/reactivar` |
| Consultar componentes de un combo | `GET /api/platillos/:id/componentes` |
| Reemplazar componentes de un combo | `PUT /api/platillos/:id/componentes` |
| Estado del servicio y de MySQL | `GET /api/health` |

No existe `DELETE`: los platillos **nunca se borran** (RN-05), se desactivan.

## 2. Reglas de negocio

- **Precio:** mayor que cero, máximo dos decimales y dentro de `DECIMAL(10,2)`.
- **Nombre:** obligatorio, único, máximo 120 caracteres.
- **Tipo:** `GUISO`, `INDIVIDUAL`, `BEBIDA` o `COMBO`.
- **Ingrediente:** `ingrediente_id` solo se permite en platillos `BEBIDA` (bebidas de reventa, RN-15).
- **Desactivación lógica:** pone `activo = 0` y `disponible = 0`. El registro y su histórico permanecen.
- **Desactivado no se ofrece:** no aparece en `GET /api/platillos` por defecto ni con `soloVendibles=true`, no se puede editar ni cambiar su disponibilidad, y los consumidores (p. ej. recetas) deben rechazarlo.
- **Histórico intacto:** `pedidos_partidas.platillo_id` es FK `ON DELETE RESTRICT` y el precio se congela en `pedidos_partidas.precio_unitario` (RN-06). Un platillo con pedidos no puede borrarse físicamente.
- **Combos:** solo un `COMBO` tiene componentes; no puede contenerse a sí mismo, repetir platillos, incluir otro combo ni platillos desactivados.

### Semántica de estado

| Estado | `activo` | `disponible` | Listado por defecto | `soloVendibles=true` | Se puede pedir | Histórico |
|---|---|---|---|---|---|---|
| Activo disponible | 1 | 1 | Sí | Sí | Sí | Sí |
| Agotado | 1 | 0 | Sí | No | No | Sí |
| Desactivado | 0 | 0 | No | No | No | Sí |

> El esquema impone `CHECK (activo = 1 OR disponible = 0)`: un platillo desactivado nunca queda disponible.

## 3. Instalación y ejecución

Requisitos: Node.js 20.19+ / 22.12+, MySQL 8.0.16+ y las migraciones de `03-BASE-DE-DATOS/CANONICA-PROPUESTA` aplicadas.

```bash
cd 02-BACKEND/PM/PM-01
npm ci
copy .env.example .env    # (PowerShell) ajusta credenciales si cambiaste las de cocina_api
npm run start:dev
```

El servicio queda en `http://localhost:3011/api/platillos` (o el `PORT` configurado).

> El puerto 3010 lo usa la API agrupada IV-04/05/07; por eso PM-01 usa **3011**.

Comprobación rápida: `GET http://localhost:3011/api/health` responde `{"estado":"ok","baseDeDatos":"ok"}` si el servicio llega a MySQL, o **503** si no.

### Variables de entorno

```env
PORT=3011
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173

DB_HOST=localhost
DB_PORT=3306
DB_USER=cocina_api
DB_PASSWORD=Remoto2026
DB_NAME=cocina_economica
DB_SSL=false
```

## 4. Ejemplos

### Registrar

```bash
curl -X POST http://localhost:3011/api/platillos \
  -H "Content-Type: application/json" \
  -d '{
    "nombre": "Taco de guisado",
    "tipo": "GUISO",
    "precio": 19.99,
    "descripcion": "Con arroz y salsa",
    "disponible": true
  }'
```

### Consultar

```bash
# Catálogo visible (solo activos)
curl "http://localhost:3011/api/platillos"

# Solo lo que se puede vender hoy (activos y disponibles) — usar al armar pedidos
curl "http://localhost:3011/api/platillos?soloVendibles=true"

# Incluir desactivados (auditoría / histórico)
curl "http://localhost:3011/api/platillos?activo=false"

# Detalle por ID (devuelve también desactivados)
curl "http://localhost:3011/api/platillos/1"
```

### Editar precio y disponibilidad

```bash
curl -X PUT http://localhost:3011/api/platillos/1 \
  -H "Content-Type: application/json" \
  -d '{
    "nombre": "Taco de guisado",
    "tipo": "GUISO",
    "precio": 22.50,
    "disponible": false
  }'
```

### Desactivar y reactivar

```bash
curl -X PATCH http://localhost:3011/api/platillos/1/desactivar

# Reactivar disponible (por defecto) o como agotado
curl -X PATCH http://localhost:3011/api/platillos/1/reactivar \
  -H "Content-Type: application/json" -d '{}'
curl -X PATCH http://localhost:3011/api/platillos/1/reactivar \
  -H "Content-Type: application/json" -d '{"disponible": false}'
```

### Componentes de un combo

```bash
curl -X PUT http://localhost:3011/api/platillos/10/componentes \
  -H "Content-Type: application/json" \
  -d '{
    "componentes": [
      { "platilloId": 2, "cantidad": 2 },
      { "platilloId": 3 }
    ]
  }'
```

## 5. Contrato para consumidores

- **Pedidos nuevos (PM-03 / frontend):** `GET /api/platillos?soloVendibles=true`.
- **Frontend FE-01 (Administración → Platillos):** alta, edición, agotado/disponible, desactivar y reactivar contra esta API (`VITE_PM01_URL`).
- **Recetas (PM-05):** `GET /api/platillos/:id` con `USE_REAL_PM01=true` y `PM01_BASE_URL=http://localhost:3011/api`; si `activo = 0` o `tipo = 'BEBIDA'`, se rechaza la receta (RN-15).
- **Histórico de pedidos:** se conserva en `pedidos_partidas` con el precio congelado; no depende del estado actual del catálogo.
- **Respuesta de un platillo:**
  ```json
  {
    "id": 1,
    "nombre": "Taco de guisado",
    "tipo": "GUISO",
    "precio": 19.99,
    "descripcion": "Con arroz y salsa",
    "ingrediente_id": null,
    "activo": 1,
    "disponible": 1,
    "creado_en": "2026-12-01T10:00:00.000Z",
    "actualizado_en": "2026-12-01T10:00:00.000Z"
  }
  ```

## 6. Pruebas

```bash
# Unitarias (no requieren base de datos)
npm test

# Integración contra MySQL real; se omiten si no hay DB_HOST
DB_HOST=localhost DB_USER=cocina_api DB_PASSWORD=Remoto2026 DB_NAME=cocina_economica npm run test:e2e
# En PowerShell: $env:DB_HOST="localhost"; $env:DB_USER="cocina_api"; $env:DB_PASSWORD="Remoto2026"; $env:DB_NAME="cocina_economica"; npm run test:e2e
```

Las pruebas e2e crean datos con prefijo `E2E-CAT-...` y los limpian al final. Verifican el alta, edición, desactivación, filtros de venta y que la FK impide borrar un platillo con pedidos históricos.

## 7. Estructura

```text
02-BACKEND/PM/PM-01/
├── src/
│   ├── database/mysql.provider.ts
│   ├── platillos/
│   │   ├── platillos.router.ts
│   │   └── platillos.router.spec.ts
│   ├── salud/
│   │   ├── salud.controller.ts
│   │   └── salud.controller.spec.ts
│   ├── app.module.ts
│   └── main.ts
├── test/platillos.e2e-spec.ts
├── .env.example
├── package.json
└── README.md
```

## 8. Origen

Este servicio proviene de la carpeta `catalogo` del paquete `modulo-PM-01`, que se extrajo de `modulo-PM-01/ventas` (BD-03) para que el catálogo tenga identidad, puerto y documentación propios. Al integrarlo al proyecto se cambió el puerto a 3011, se permitieron varios orígenes CORS, se añadió `GET /api/health` y se conectó el frontend. Las carpetas `recetas` y `ventas` de ese paquete no se ejecutan: recetas corresponde a PM-05 y ventas a IV-04/05/07 y PM-07.
