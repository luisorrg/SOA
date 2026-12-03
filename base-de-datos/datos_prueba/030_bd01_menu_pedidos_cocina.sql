-- =============================================================================
-- Datos de prueba 030 · BD-01 · platillos, menú, recetas, pedidos y preparación
--
-- Escenario del 2026-12-01 (menú 100 PUBLICADO):
--   * Pedido 1  PENDIENTE       2 tacos + 1 agua de jamaica (aún sin cobrar).
--   * Pedido 2  EN_PREPARACION  hamburguesa + papas -> preparaciones 61 y 62
--                               (venta 2 con pago parcial).
--   * Pedido 3  ENTREGADO       1 taco (servido del lote 60) + 1 refresco
--                               (venta 1 PAGADA y facturada).
-- Los consumos de inventario de las preparaciones están en 020_bd02_inventario.sql
-- con origen_id = id de la preparación y la misma idempotency_key.
-- =============================================================================
SET NAMES utf8mb4;

-- -----------------------------------------------------------------------------
-- Platillos (S2). Las bebidas de reventa apuntan a su ingrediente (INT-06).
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `platillos` (`id`, `nombre`, `tipo`, `precio`, `descripcion`, `ingrediente_id`, `activo`, `disponible`) VALUES
  (10, 'Tacos al pastor',      'GUISO',      85.00, 'Orden de tacos',                       NULL, 1, 1),
  (11, 'Hamburguesa sencilla', 'INDIVIDUAL', 65.00, NULL,                                   NULL, 1, 1),
  (12, 'Papas fritas',         'INDIVIDUAL', 45.00, NULL,                                   NULL, 1, 1),
  (13, 'Agua de jamaica',      'BEBIDA',     20.00, 'Preparada en casa, sin receta (RN-15)', NULL, 1, 1),
  (14, 'Torta de carnitas',    'INDIVIDUAL', 75.00, NULL,                                   NULL, 1, 1),
  (15, 'Menú familiar',        'COMBO',     250.00, '2 tacos, 1 papas, 2 aguas de jamaica', NULL, 1, 1),
  (20, 'Pozole rojo',          'GUISO',      95.00, NULL,                                   NULL, 1, 1),
  (21, 'Agua embotellada',     'BEBIDA',     15.00, '600 ml',                                 18, 1, 1),
  (22, 'Refresco de lata',     'BEBIDA',     25.00, '355 ml',                                 17, 1, 1);

INSERT IGNORE INTO `combo_componentes` (`combo_id`, `platillo_id`, `cantidad`) VALUES
  (15, 10, 2),
  (15, 12, 1),
  (15, 13, 2);

-- -----------------------------------------------------------------------------
-- Menú por fecha (S3)
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `menu_fecha` (`id`, `fecha`, `estado`, `publicado_en`) VALUES
  (100, '2026-12-01', 'PUBLICADO', '2026-11-30 18:00:00.000'),
  (101, '2026-12-02', 'BORRADOR',  NULL);

INSERT IGNORE INTO `menu_platillos` (`id`, `menu_id`, `platillo_id`, `orden`, `activo`) VALUES
  (1, 100, 10, 1, 1),
  (2, 100, 11, 2, 1),
  (3, 100, 12, 3, 1),
  (4, 100, 13, 4, 1),
  (5, 100, 22, 5, 1),
  (6, 101, 20, 1, 1),
  (7, 101, 14, 2, 1),
  (8, 101, 21, 3, 1);

-- -----------------------------------------------------------------------------
-- Recetas (S5). Bebidas no tienen receta (RN-15).
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `recetas` (`id`, `platillo_id`, `version`, `rendimiento_porciones`, `actualizado_por`) VALUES
  (50, 10, 1, 40, 1),  -- Tacos al pastor: lote de 40 porciones
  (51, 11, 1,  1, 1),  -- Hamburguesa sencilla: individual
  (52, 12, 1,  1, 1),  -- Papas fritas: individual
  (53, 14, 1,  1, 1),  -- Torta de carnitas: individual
  (54, 20, 1, 30, 1);  -- Pozole rojo: lote de 30 porciones

INSERT IGNORE INTO `receta_ingredientes` (`id`, `receta_id`, `ingrediente_id`, `cantidad`, `unidad`, `orden`) VALUES
  (100, 50,  4,   1.500, 'kg',  1),  -- Carne de cerdo
  (101, 50,  7,   2.000, 'kg',  2),  -- Jitomate
  (102, 50,  8,   0.500, 'kg',  3),  -- Cebolla
  (103, 50,  9,   0.300, 'kg',  4),  -- Chile guajillo
  (110, 51,  5, 150.000, 'g',   1),  -- Carne molida de res
  (111, 51,  2,   1.000, 'pza', 2),  -- Pan de hamburguesa
  (120, 52,  3,   0.250, 'kg',  1),  -- Papa
  (121, 52, 10,  50.000, 'ml',  2),  -- Aceite vegetal
  (130, 53,  4, 120.000, 'g',   1),  -- Carne de cerdo
  (131, 53,  2,   1.000, 'pza', 2),  -- Pan
  (140, 54,  6,   2.000, 'kg',  1),  -- Maíz pozolero
  (141, 54,  4,   3.000, 'kg',  2),  -- Carne de cerdo
  (142, 54,  9,   0.200, 'kg',  3),  -- Chile guajillo
  (143, 54,  8,   0.300, 'kg',  4);  -- Cebolla

-- -----------------------------------------------------------------------------
-- Pedidos (S4) con sus partidas (precio congelado RN-06) e historial.
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `pedidos`
  (`id`, `folio`, `estado`, `modalidad`, `canal`, `nombre_cliente`, `observaciones`, `registrado_por`, `registrado_en`) VALUES
  (1, 'P-20261201-0001', 'PENDIENTE',      'PARA_LLEVAR', 'WHATSAPP',  'María',            'Recoge a las 14:00', 2, '2026-12-01 11:50:00.000'),
  (2, 'P-20261201-0002', 'EN_PREPARACION', 'COMER_AQUI',  'MOSTRADOR', 'Carlos',           NULL,                 2, '2026-12-01 12:10:00.000'),
  (3, 'P-20261201-0003', 'ENTREGADO',      'COMER_AQUI',  'MOSTRADOR', 'Carlos Hernández', NULL,                 2, '2026-12-01 12:45:00.000');

INSERT IGNORE INTO `pedidos_partidas` (`id`, `pedido_id`, `platillo_id`, `cantidad`, `precio_unitario`, `importe`, `observaciones`) VALUES
  (1, 1, 10, 2, 85.00, 170.00, 'Sin cebolla'),
  (2, 1, 13, 1, 20.00,  20.00, NULL),
  (3, 2, 11, 1, 65.00,  65.00, NULL),
  (4, 2, 12, 1, 45.00,  45.00, 'Bien doradas'),
  (5, 3, 10, 1, 85.00,  85.00, NULL),
  (6, 3, 22, 1, 25.00,  25.00, NULL);

INSERT IGNORE INTO `pedidos_historial`
  (`id`, `pedido_id`, `tipo`, `estado_anterior`, `estado_nuevo`, `motivo`, `usuario_id`, `autorizado_por`, `fecha`) VALUES
  (1, 1, 'CREACION',   NULL,             'PENDIENTE',      NULL, 2, NULL, '2026-12-01 11:50:00.000'),
  (2, 2, 'CREACION',   NULL,             'PENDIENTE',      NULL, 2, NULL, '2026-12-01 12:10:00.000'),
  (3, 2, 'TRANSICION', 'PENDIENTE',      'EN_PREPARACION', NULL, 3, NULL, '2026-12-01 12:20:00.000'),
  (4, 3, 'CREACION',   NULL,             'PENDIENTE',      NULL, 2, NULL, '2026-12-01 12:45:00.000'),
  (5, 3, 'TRANSICION', 'PENDIENTE',      'EN_PREPARACION', NULL, 3, NULL, '2026-12-01 12:50:00.000'),
  (6, 3, 'TRANSICION', 'EN_PREPARACION', 'LISTO',          NULL, 3, NULL, '2026-12-01 13:00:00.000'),
  (7, 3, 'TRANSICION', 'LISTO',          'ENTREGADO',      NULL, 2, NULL, '2026-12-01 13:05:00.000');

-- -----------------------------------------------------------------------------
-- Preparaciones (S5). Cada una referencia su receta.
--   60 LOTE   Tacos al pastor, 40 porciones; 1 ya asignada al pedido 3.
--   61 PEDIDO Hamburguesa del pedido 2.
--   62 PEDIDO Papas del pedido 2.
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `preparaciones`
  (`id`, `tipo`, `platillo_id`, `receta_id`, `pedido_id`, `porciones`, `porciones_disponibles`, `estado`, `decision`, `idempotency_key`, `registrado_por`, `registrado_en`) VALUES
  (60, 'LOTE',   10, 50, NULL, 40,   39, 'CONSUMIDA', NULL, 'prep-60', 3, '2026-12-01 08:00:00.000'),
  (61, 'PEDIDO', 11, 51,    2,  1, NULL, 'CONSUMIDA', NULL, 'prep-61', 3, '2026-12-01 12:20:00.000'),
  (62, 'PEDIDO', 12, 52,    2,  1, NULL, 'CONSUMIDA', NULL, 'prep-62', 3, '2026-12-01 12:21:00.000');

INSERT IGNORE INTO `preparacion_asignaciones` (`id`, `preparacion_id`, `pedido_partida_id`, `porciones`, `asignado_por`, `asignado_en`) VALUES
  (1, 60, 5, 1, 3, '2026-12-01 12:50:00.000');

-- En unidad base; coinciden 1:1 con los CONSUMO de movimientos_inventario.
INSERT IGNORE INTO `insumos_calculados` (`id`, `preparacion_id`, `ingrediente_id`, `cantidad`, `unidad`) VALUES
  (1, 60,  4, 1.500, 'kg'),
  (2, 60,  7, 2.000, 'kg'),
  (3, 60,  8, 0.500, 'kg'),
  (4, 60,  9, 0.300, 'kg'),
  (5, 61,  5, 0.150, 'kg'),
  (6, 61,  2, 1.000, 'pza'),
  (7, 62,  3, 0.250, 'kg'),
  (8, 62, 10, 0.050, 'l');
