=============================================================================
BASE DE DATOS · BD-01 (Yamileth Bohórquez)
Módulo: datos de menú, pedidos, cocina y preparación
=============================================================================

Directorio: base-de-datos/
------------------------

Estructura de archivos:

  000_bd01_dependencias_minimas.sql
    └─ Crea tablas compartidas mínimas (usuarios, ingredientes) si aún no existen.
    └─ Depende de NADA más; es el punto de partida.
    └─ Si BD-02 y BD-03 ya instalaron sus migraciones, este archivo queda
      "no-op" y no modifica sus datos.

  010_bd01_platillos.sql
    └─ Tabla platillos + combo_componentes (S2 · PM-01).
    └─ Mínimo para catálogo de platillos, precios y disponibilidad.
    └─ FK a usuarios (id) y auto-referencias a platillos.

  020_bd01_menu_fecha.sql
    └─ Tabla menu_fecha + menu_platillos (S3 · PM-02).
    └─ Menú por fecha con estado BORRADOR / PUBLICADO.
    └─ Relación N:M entre menú y platillos con orden de aparición.
    └─ FK a platillos (ON DELETE SET NULL).

  030_bd01_pedidos.sql
    └─ Tabla pedidos + pedidos_partidas + pedidos_historial (S4 · PM-03, PM-04).
    └─ Pedidos con partidas (plato, cantidad, precio_unitario congelado RN-06).
    └─ Historial de transiciones de estado (RN-03, RN-08).
    └─ FK a usuarios (registrado_por).

  040_bd01_recetas.sql
    └─ Tabla recetas + receta_ingredientes + preparaciones + insumos_calculados (S5 · PM-05, PM-06).
    └─ Receta por platillo con ingredientes, cantidades y unidad.
    └─ Preparaciones LOTE (guiso) y PEDIDO (individual por pedido).
    └─ Cálculo de insumos para N porciones.
    └─ Bebidas (tipo BEBIDA) NO tienen fila en receta_ingredientes (RN-15).

Órdenes críticas al correr las migraciones:

  1. Ejecutar 000_bd01_dependencias_minimas.sql PRIMERO.
     Este archivo instala "usuarios" (FK para todo lo demás) e
     "ingredientes" (BD-02). Si ya los tienes de entregables previos, este
     archivo es un no-op.

  2. Luego, en orden numérico: 010 → 020 → 030 → 040.
     Cada archivo asume que las tablas precedentes ya existen.

  3. Los scripts usan CREATE TABLE IF NOT EXISTS y INSERT IGNORE, por lo que
     son seguros para re-ejecutar sobre una instancia ya poblada.
     No borran datos existentes; solo llenan huecos vacíos.

Relaciones entre módulos (ADR-02 / DA-03 sección 3):

  * BD-03 (Edvaldo Flores)       -> Servicio S1: usuarios, roles, sesiones, autorizaciones.
    * Tablas de BD-01 dependen de usuarios.id (registrado_por, actualizado_por).
    * Sin usuarios creados por BD-03, BD-01 no debe insertar datos en sus FK.

  * BD-02 (Miguel Ángel Lopez)   -> Servicio S6: ingredientes, lotes, movimientos, caducidad.
    * Tablas de BD-01 dependen de ingredientes.id (receta_ingredientes.ingrediente_id).
    * Los ids 4, 5, 9 en ingredientes coinciden con los ejemplos del contrato YAML.

  * BD-01 (Yamileth Bohórquez)   -> Servicios S2, S3, S4, S5 (este módulo).
    * Propia responsabilidad: platillos, menú, pedidos, recetas, preparación.

Integraciones con otros backends (INT-01 a INT-06 / DA-03 sección 6):

  * INT-01: Preparación (S5) -> Inventario (S6). POST /consumos con Idempotency-Key.
    * Cada preparación LOTE descuenta ingredientes UNA SOLA vez.
    * Si falta insumo: alerta RN-14, no bloquea, respuesta REQUIERE_DECISION.

  * INT-04: Ventas (S8) -> Pedidos (S4). GET /pedidos/{id} al generar venta.
    * Copia partidas y precios congelados (RN-06).

  * INT-05: Pedidos (S4) -> Ventas (S8). GET /ventas?pedidoId= al cancelar.
    * Si venta PAGADA -> 409 PEDIDO_COBRADO (primer cancelar la venta).

  * INT-06: Ventas (S8) -> Inventario (S6). POST /consumos con llave venta-{id}-bebidas.
    * Al confirmar cobro con bebidas (DP-03 de DA-02).

Flujos de negocio soportados por el esquema:

  1. Publicar menú por fecha (menú BORRADOR -> PUBLICADO).
  2. Capturar pedido validando que platillos estén en menú publicado, activos y disponibles.
  3. Pasar pedido a EN_PREPARACION (dispara descuento de insumos vía INT-01).
  4. Para GUISOS: crear preparación LOTE, calcular insumos, solicitar consumo a inventario.
  5. Para INDIVIDUALES: asignar porciones, descuento único al preparar (RN-13).
  6. Registrar decisión ante faltantes (SUSTITUIR / PREPARAR_CON_DISPONIBLE / ESPERAR_COMPRA / DEJAR_DE_OFRECER).
  7. Transiciones de estado: PENDIENTE -> EN_PREPARACION -> LISTO -> ENTREGADO.
  8. Cancelación: antes de preparar = sin autorización; después = requiere autorización + motivo.
     Si pago PAGADO -> 409 PEDIDO_COBRADO (primero cancelar venta).

Uso en desarrollo local:

  mysql -u root -proot123 tiendita_online < base-de-datos/000_bd01_dependencias_minimas.sql
  mysql -u root -proot123 tiendita_online < base-de-datos/010_bd01_platillos.sql
  mysql -u root -proot123 tiendita_online < base-de-datos/020_bd01_menu_fecha.sql
  mysql -u root -proot123 tiendita_online < base-de-datos/030_bd01_pedidos.sql
  mysql -u root -proot123 tiendita_online < base-de-datos/040_bd01_recetas.sql

  # Luego insertar datos de prueba (opcional):
  mysql -u root -proot123 tiendita_online < base-de-datos/prueba_datos.sql

Notas finales:

  - Las migraciones están diseñadas para ser idempotentes (safe en re-ejecución).
  - Si BD-02 o BD-03 ya corrieron sus migraciones previas, los archivos 000 y los
    archivos de este módulo no tocan sus tablas; simplemente CREATE IF NOT EXISTS.
  - Los CHECK constraints validan reglas de negocio a nivel de BD (precio > 0,
    cantidad >= 1, estados válidos, etc.).
  - El campo `importe` en pedidos_partidas se calcula como cantidad * precio_unitario;
    la aplicación debe mantener la consistencia o usar un Trigger si se prefiere.
  - Las tablas `insumos_calculados` y `pedidos_historial` son opcionales para
    persistencia; sirven principalmente como documentación del contrato y para QA.
=============================================================================
