# Base de datos unificada · Cocina económica

Esquema único de los tres módulos de datos. Sustituye a las carpetas
`base-de-datos` (BD-01), `base-de-datos-bd02` (BD-02) y `modulo-BC-03/database`
(BD-03), que no se podían instalar juntas.

| Módulo | Responsable | Tablas |
|---|---|---|
| BD-01 · Menú, pedidos y cocina | Yamileth Bohórquez | platillos, combo_componentes, menu_fecha, menu_platillos, pedidos, pedidos_partidas, pedidos_historial, recetas, receta_ingredientes, preparaciones, preparacion_asignaciones, insumos_calculados |
| BD-02 · Compras e inventario | Miguel Ángel Lopez Armenta | unidades, ingredientes, proveedores, proveedor_ingredientes, compras, compra_partidas, lotes, movimientos_inventario, conteos, conteo_lineas, idempotency_keys |
| BD-03 · Usuarios, ventas y facturación | Edvaldo Flores | roles, usuarios, clientes, ventas, venta_partidas, pagos, comprobantes, facturas |

## Orden de las migraciones

Se ejecutan en orden numérico. Cada archivo solo depende de los anteriores.

| # | Archivo | Módulo | Depende de |
|---|---|---|---|
| 010 | `010_bd03_roles_usuarios_clientes.sql` | BD-03 | — |
| 020 | `020_bd02_unidades_ingredientes.sql` | BD-02 | — |
| 030 | `030_bd02_proveedores_compras.sql` | BD-02 | 010, 020 |
| 040 | `040_bd02_lotes_movimientos.sql` | BD-02 | 010, 020, 030 |
| 050 | `050_bd01_platillos.sql` | BD-01 | 020 |
| 060 | `060_bd01_menu_fecha.sql` | BD-01 | 050 |
| 070 | `070_bd01_pedidos.sql` | BD-01 | 010, 050 |
| 080 | `080_bd01_recetas_preparaciones.sql` | BD-01 | 010, 020, 050, 070 |
| 090 | `090_bd03_ventas_pagos_facturacion.sql` | BD-03 | 010, 050, 070 |

Los datos de prueba van después, también en orden: `datos_prueba/010` → `020` → `030` → `040`.
Al final, `datos_prueba/verificacion.sql` debe devolver **0 filas en cada consulta**.

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS cocina_economica CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"

for f in migraciones/*.sql; do mysql -u root -p cocina_economica < "$f"; done
for f in datos_prueba/0*.sql; do mysql -u root -p cocina_economica < "$f"; done
mysql -u root -p cocina_economica < datos_prueba/verificacion.sql
```

En Windows (PowerShell), el mismo orden archivo por archivo con `Get-Content archivo.sql | mysql -u root -p cocina_economica`, o abriéndolos en MySQL Workbench uno tras otro.

Las migraciones usan `CREATE TABLE IF NOT EXISTS` e `INSERT IGNORE`, así que se pueden volver a ejecutar sin duplicar datos. Requieren **MySQL 8.0.16 o superior** (para que los `CHECK` se apliquen). En **TiDB Cloud** los `CHECK` solo se aplican con `SET GLOBAL tidb_enable_check_constraint = ON`.

## Convenciones comunes

- Llaves primarias y foráneas: `INT UNSIGNED` en todos los módulos.
- Fechas `DATETIME(3)`; auditoría con `creado_en` / `actualizado_en`.
- Banderas `activo TINYINT(1)`; estados como `ENUM` en MAYÚSCULAS.
- Nombres en `snake_case`.
- Folios `PREFIJO-YYYYMMDD-NNNN`: `P-` pedidos, `V-` ventas, `PAG-` pagos, `T-` comprobantes, `FAC-` facturas.
- Platillos, pedidos y usuarios **no se borran**: se desactivan o cancelan. Por eso casi todas las FK son `RESTRICT`.
- Saldos y movimientos de inventario en la unidad base del ingrediente (`kg`, `l`, `pza`). Las recetas pueden usar `g` o `ml`; se convierten con `unidades.factor_a_base`.

## Diferencias que había y cómo quedaron

### Entre los tres módulos

| Diferencia | Antes | Ahora |
|---|---|---|
| Tipo de los ID | BD-01 y BD-02 `INT UNSIGNED`; BD-03 `BIGINT UNSIGNED`. MySQL no crea una FK entre tipos distintos, así que `ventas.pedido_id → pedidos.id` y las FK a `usuarios` fallaban | Todo `INT UNSIGNED` |
| Tabla `usuarios` | Tres definiciones distintas: BD-01/02 (`usuario`, `activo`), BD-03 SQL (`rol_id`, `correo`, `password_hash`), BD-03 código (`estado`, `created_at`) | Una sola tabla con todas las columnas necesarias (`rol_id`, `nombre`, `usuario`, `correo`, `password_hash`, `activo`…) |
| Usuarios de prueba | BD-01/02: Propietaria, Caja 1, Cocina 1, Almacén 1. BD-03: Administrador, Juan Perez, Maria Lopez con los mismos ID 1–3 | Los 4 usuarios de BD-01/02, cada uno con su rol (se agregó el rol `ALMACEN`) |
| Tabla `ingredientes` | BD-01 versión mínima; BD-02 versión extendida con `ALTER` condicionales; el ingrediente 14 se llamaba "Agua" en uno y "Agua purificada" en otro | Una sola definición (la de BD-02) y un solo catálogo de 18 ingredientes |
| Archivos `000_*_dependencias_minimas.sql` | Cada módulo creaba su propia copia de `usuarios`/`ingredientes` | Eliminados: el orden de migraciones ya garantiza las dependencias |
| Unidades en recetas | BD-01 `ENUM('kg','g','l','ml','pza')`; BD-02 tabla `unidades` | `receta_ingredientes.unidad` es FK a `unidades.clave` |
| Nombres de columnas | `created_at` vs `creado_en`, `nombreCliente` (camelCase), `impuesto` vs `impuestos`, `fecha_venta` vs `vendido_en` | `creado_en`, `nombre_cliente`, `impuestos`, `vendido_en` |
| Estados | BD-03 SQL en mayúsculas (`PAGADA`), BD-03 código en minúsculas (`pagada`, `completado`) | Todo en mayúsculas, igual que BD-01 y BD-02 |
| `02_integracion_bd01.sql` | FK de ventas a pedidos pendiente "hasta acordar con BD-01" | Incluida en la migración 090 |
| Fechas de los ejemplos | Pedidos del 02-dic con menú publicado del 03-dic; compras de noviembre | Escenario único del 01-dic-2026 que recorre los tres módulos |

### BD-01 · Menú, pedidos y cocina

- **`combo_componentes` no se podía crear.** Tenía un `CHECK` sobre `combo_id`, que también tenía `ON DELETE CASCADE`, y MySQL lo rechaza (error 3823). Ahora la FK es `RESTRICT`.
- **Preparaciones sin receta.** `preparaciones.receta_id` admitía NULL y la preparación 61 no tenía receta. Ahora es `NOT NULL`: toda preparación referencia su receta.
- **Regla LOTE/PEDIDO solo en el backend.** Se quitó porque la FK de `pedido_id` era `SET NULL`. Con la FK en `RESTRICT`, ahora hay un `CHECK`: un LOTE no lleva pedido y un PEDIDO siempre lo lleva.
- **Partidas que se borraban con el pedido.** `pedidos_partidas` e historial tenían `ON DELETE CASCADE`, así que borrar un pedido borraba sus partidas. Ahora es `RESTRICT` y cada pedido conserva sus partidas.
- **`menu_platillos.platillo_id` admitía NULL** (`SET NULL`) aunque los platillos no se borran. Ahora es `NOT NULL`.
- **`menu_fecha.platillos_ids` duplicaba `menu_platillos`** en un JSON y podía quedar desalineado. Se quitó la columna; la vista `vw_menu_fecha` devuelve el mismo `platillos_ids`.
- **Folio de pedido.** No era único y los ejemplos tenían 3 dígitos (`P-20261202-001`). Ahora es `UNIQUE` y con 4 dígitos.
- **Errores en los datos de prueba:**
  - la hamburguesa usaba "Tortilla" como pan;
  - una receta individual rendía 30 porciones;
  - el combo no tenía componentes;
  - pedidos con platillos que no estaban en el menú publicado.
- **Nuevas tablas y columnas:**
  - `preparacion_asignaciones`: qué porciones de un lote de guiso se sirvieron a qué partida (RN-12);
  - `platillos.ingrediente_id`, para que la venta de una bebida de reventa sepa qué ingrediente descontar (INT-06);
  - `pedidos_historial.autorizado_por`, para las cancelaciones que requieren autorización;
  - `preparaciones.decision` e `idempotency_key`.

### BD-02 · Compras e inventario

- **Clave contra duplicados.** `idempotency_key` solo tenía índice normal. Ahora `(idempotency_key, lote_id)` es `UNIQUE`: un reintento no puede descontar dos veces del mismo lote. Un consumo FEFO que toca varios lotes sí puede compartir llave.
- **Cuadre de saldos en el kardex.** Nuevos `CHECK`:
  - `saldo_nuevo = saldo_anterior + cantidad`;
  - signo según el tipo de movimiento (entradas positivas, salidas negativas);
  - `motivo` obligatorio en AJUSTE, MERMA y CADUCIDAD.
- **Saldo del lote igual a la suma de sus movimientos.**
  - Antes no cuadraba: había lotes sin entrada y recepciones sin movimiento.
  - Se agregó el origen `INVENTARIO_INICIAL` y cada lote tiene ahora su movimiento de entrada.
- **`compras.total_recibido` de la compra 2** decía 390.00. Con lo aceptado da 9 × 25 + 9 × 18 = **387.00**.
- **Recepción y conteos.**
  - Nuevo `CHECK`: aceptada + rechazada = comprada.
  - `diferencia` del conteo validada.
  - `UNIQUE` en nota de proveedor y en código de lote.

### BD-03 · Usuarios, ventas y facturación

- **El código no coincidía con su propio SQL.** Los routers usaban columnas que `01_bd03.sql` no creaba:
  - `usuarios.estado` y `roles.nombre_rol`;
  - `ventas.folio`, `ventas.impuesto`, `ventas.metodo_pago` y `ventas.fecha_venta`;
  - `pagos.folio_pago`, `pagos.metodo_pago` y `pagos.fecha_pago`;
  - `comprobantes.pago_id` y `comprobantes.descripcion`;
  - `facturas.rfc_emisor`, `facturas.fecha_emision`…

  Las tablas ahora tienen la unión necesaria y los routers se actualizaron al esquema.
- **El SQL dentro del README era una tercera versión distinta.** Se quitó; el README apunta a esta carpeta.
- **Nueva tabla `venta_partidas`.** Copia las partidas del pedido con su precio congelado (INT-04 / RN-06). El total de la venta se calcula en el backend desde `pedidos_partidas`; ya no lo manda el navegador.
- **Nuevos `CHECK`:**
  - `total = subtotal - descuento + impuestos` en ventas;
  - total de factura;
  - factura emitida con fecha.

## Diagrama relacional

```mermaid
erDiagram
    %% BD-03 usuarios
    ROLES ||--o{ USUARIOS : "rol_id"
    %% BD-02 inventario
    UNIDADES ||--o{ COMPRA_PARTIDAS : "unidad"
    UNIDADES ||--o{ RECETA_INGREDIENTES : "unidad"
    PROVEEDORES ||--o{ PROVEEDOR_INGREDIENTES : surte
    INGREDIENTES ||--o{ PROVEEDOR_INGREDIENTES : "es surtido"
    PROVEEDORES ||--o{ COMPRAS : vende
    COMPRAS ||--|{ COMPRA_PARTIDAS : contiene
    INGREDIENTES ||--o{ COMPRA_PARTIDAS : ""
    COMPRAS o|--o{ LOTES : "recepcion"
    INGREDIENTES ||--o{ LOTES : ""
    LOTES ||--|{ MOVIMIENTOS_INVENTARIO : kardex
    CONTEOS ||--|{ CONTEO_LINEAS : ""
    LOTES ||--o{ CONTEO_LINEAS : ""
    USUARIOS ||--o{ COMPRAS : registra
    USUARIOS ||--o{ MOVIMIENTOS_INVENTARIO : ejecuta
    %% BD-01 menu, pedidos y cocina
    INGREDIENTES o|--o{ PLATILLOS : "bebida reventa"
    PLATILLOS ||--o{ COMBO_COMPONENTES : combo
    MENU_FECHA ||--|{ MENU_PLATILLOS : incluye
    PLATILLOS ||--o{ MENU_PLATILLOS : ""
    USUARIOS ||--o{ PEDIDOS : registra
    PEDIDOS ||--|{ PEDIDOS_PARTIDAS : contiene
    PLATILLOS ||--o{ PEDIDOS_PARTIDAS : ""
    PEDIDOS ||--|{ PEDIDOS_HISTORIAL : ""
    PLATILLOS ||--o| RECETAS : ""
    RECETAS ||--|{ RECETA_INGREDIENTES : ""
    INGREDIENTES ||--o{ RECETA_INGREDIENTES : ""
    RECETAS ||--o{ PREPARACIONES : "receta_id"
    PEDIDOS o|--o{ PREPARACIONES : "tipo PEDIDO"
    PREPARACIONES ||--o{ PREPARACION_ASIGNACIONES : "porciones LOTE"
    PEDIDOS_PARTIDAS ||--o{ PREPARACION_ASIGNACIONES : ""
    PREPARACIONES ||--o{ INSUMOS_CALCULADOS : ""
    %% BD-03 ventas
    PEDIDOS ||--o| VENTAS : cobra
    CLIENTES o|--o{ VENTAS : ""
    USUARIOS ||--o{ VENTAS : cajero
    VENTAS ||--|{ VENTA_PARTIDAS : copia
    PEDIDOS_PARTIDAS ||--o| VENTA_PARTIDAS : ""
    VENTAS ||--o{ PAGOS : ""
    VENTAS ||--o{ COMPROBANTES : ""
    PAGOS o|--o{ COMPROBANTES : ampara
    VENTAS ||--o| FACTURAS : ""
    CLIENTES o|--o{ FACTURAS : ""
```

Relaciones entre módulos que **no** son FK (por diseño): `movimientos_inventario.origen_tipo` + `origen_id` apuntan a la preparación, compra, venta o conteo que causó el movimiento. `verificacion.sql` comprueba que existan y que las cantidades coincidan con `insumos_calculados`.

## Escenario de los datos de prueba (01-dic-2026)

| Pedido | Estado | Contenido | Cocina | Venta |
|---|---|---|---|---|
| 1 `P-20261201-0001` | PENDIENTE | 2 tacos + agua de jamaica | — | sin venta (para probar `POST /api/ventas`) |
| 2 `P-20261201-0002` | EN_PREPARACION | hamburguesa + papas | preparaciones 61 y 62 (PEDIDO) | venta 2 PARCIAL, pago con tarjeta de 50.00 |
| 3 `P-20261201-0003` | ENTREGADO | 1 taco + refresco | 1 porción del lote 60 (tacos, 40 porciones) | venta 1 PAGADA, ticket, factura en BORRADOR, refresco descontado del lote 14 |

Inventario: 3 compras (recibida, recibida parcial con rechazo, registrada), 14 lotes (utilizables, por vencer y vencido), 24 movimientos y 1 conteo físico con diferencia.
