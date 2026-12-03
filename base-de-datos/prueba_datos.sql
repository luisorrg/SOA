

-- -----------------------------------------------------------------------------
-- 1) Usuarios mínimos (BD-03). Si ya los tienes, ignora o adapta.
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `usuarios` (`id`, `nombre`, `usuario`, `activo`) VALUES
  (1, 'Propietaria', 'propietaria', 1),
  (2, 'Caja 1',       'caja1',       1),
  (3, 'Cocina 1',     'cocina1',     1),
  (4, 'Almacén 1',    'almacen1',    0);

-- -----------------------------------------------------------------------------
-- 2) Ingredientes básicos (BD-02). Si ya los tienes, ignora o adapta.
--    Los ids 4, 5 y 9 son los que usa el contrato YAML y DA-02 (ejemplos).
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `ingredientes` (`id`, `nombre`, `unidad_base`, `activo`) VALUES
  (1, 'Tortilla',            'pza', 1),
  (2, 'Pan de hamburguesa',  'pza', 1),
  (3, 'Papa',              'kg',  1),
  (4, 'Carne de cerdo',     'kg',  1),    -- ejemplo RN-13 / INT-01
  (5, 'Carne molida de res','kg',  1),    -- ejemplo RN-13 / individuales
  (6, 'Maíz pozolero',     'kg',  1),
  (7, 'Jitomate',          'kg',  1),
  (8, 'Cebolla',           'kg',  1),
  (9, 'Chile guajillo',    'kg',  1),    -- ejemplo RN-15 / bebidas (aunque es kg)

  (10, 'Aceite vegetal',   'l',   1),
  (11, 'Sal',              'kg',  1),
  (12, 'Lechuga',          'kg',  1),
  (13, 'Queso amarillo',   'kg',  1),
  (14, 'Agua',             'l',   1),
  (15, 'Nopales',          'kg',  1),
  (16, 'Chicharrón de cerdo','kg', 1);

-- -----------------------------------------------------------------------------
-- 3) Platillos del catálogo (S2 / BD-01).
--    Tipos: GUISO (ej. Tacos al pastor), INDIVIDUAL (Hamburguesa), BEBIDA, COMBO.
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `platillos` (`id`, `nombre`, `tipo`, `precio`, `activo`, `disponible`) VALUES
  (10, 'Tacos al pastor',      'GUISO',  85.00, 1, 1),
  (11, 'Hamburguesa sencilla', 'INDIVIDUAL', 65.00, 1, 1),
  (12, 'Papas fritas',        'INDIVIDUAL', 45.00, 1, 1),
  (13, 'Agua de jamaica',     'BEBIDA', 20.00, 1, 1),
  (14, 'Torta de carnitas',   'INDIVIDUAL', 75.00, 1, 1),
  (15, 'Menú familiar',       'COMBO',  250.00, 1, 1),

  (20, 'Pozole rojo',         'GUISO',  95.00, 1, 1),
  (21, 'Agua',                'BEBIDA', 15.00, 1, 1);

-- -----------------------------------------------------------------------------
-- 4) Menú por fecha (S3 / BD-01).
--    Insertamos una fecha con menú en BORRADOR y otra ya PUBLICADA.
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `menu_fecha` (`id`, `fecha`, `estado`, `publicado_en`, `platillos_ids`) VALUES
  (100, '2026-12-02', 'BORRADOR', NULL, NULL),
  (101, '2026-12-03', 'PUBLICADO',  '2026-12-02 18:00:00.000', '[10, 11, 13]');

-- Relación menú ↔ platillos (menú 101): orden 1=Tacos(10), 2=Hamburguesa(11), 3=Agua(13)
INSERT IGNORE INTO `menu_platillos` (`menu_id`, `platillo_id`, `orden`, `activo`) VALUES
  (101, 10, 1, 1),
  (101, 11, 2, 1),
  (101, 13, 3, 1);

-- También insertar la relación para menú 100 (aunque esté en BORRADOR)
INSERT IGNORE INTO `menu_platillos` (`menu_id`, `platillo_id`, `orden`, `activo`) VALUES
  (100, 10, 1, 1),
  (100, 11, 2, 1),
  (100, 13, 3, 1);

-- -----------------------------------------------------------------------------
-- 5) Recetas (S5 / BD-01).
--    Cada receta tiene rendimiento_porciones e ingredientes.
--    - Platillo 10 (Tacos al pastor) tiene receta con carne, jitomate, cebolla, chile.
--    - Platillo 11 (Hamburguesa sencilla) tiene receta con carne molida, pan, verduras.
--    - Bebida 13 (Agua) NO tiene receta (RN-15).
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `recetas` (`id`, `platillo_id`, `version`, `rendimiento_porciones`, `actualizado_por`) VALUES
  (50, 10, 1, 40, 1), -- Tacos al pastor rinde 40 porciones
  (51, 11, 1, 30, 1); -- Hamburguesa sencilla rinde 30 porciones

-- Ingredientes de la receta 50 (Tacos al pastor):
INSERT IGNORE INTO `receta_ingredientes` (`id`, `receta_id`, `ingrediente_id`, `cantidad`, `unidad`, `orden`) VALUES
  (100, 50, 4,  1.5, 'kg', 1), -- Carne de cerdo
  (101, 50, 7,  2.0, 'kg', 2), -- Jitomate
  (102, 50, 8,  0.5, 'kg', 3), -- Cebolla
  (103, 50, 9,  0.3, 'kg', 4); -- Chile guajillo

-- Ingredientes de la receta 51 (Hamburguesa sencilla):
INSERT IGNORE INTO `receta_ingredientes` (`id`, `receta_id`, `ingrediente_id`, `cantidad`, `unidad`, `orden`) VALUES
  (110, 51, 5,  0.25, 'kg', 1), -- Carne molida de res
  (111, 51, 1,  1,   'pza', 2), -- Tortilla (pan de hamburguesa)
  (112, 51, 3,  0.1, 'kg', 3), -- Papa (porción individual)
  (113, 51, 11, 0.02, 'kg', 4); -- Sal

-- -----------------------------------------------------------------------------
-- 6) Preparaciones iniciales (S5 / BD-01).
--    - Preparación LOTE para Tacos al pastor (platillo 10), tipo LOTE, 40 porciones.
--    - Preparación PEDIDO para una orden hipotética (se creará al pasar pedido a EN_PREPARACION).
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `preparaciones` (`id`, `tipo`, `platillo_id`, `pedido_id`, `receta_id`, `porciones`, `porciones_disponibles`, `estado`, `registrado_por`) VALUES
  (60, 'LOTE', 10, NULL, 50, 40, 40, 'CONSUMIDA', 1),
  (61, 'PEDIDO', 11, NULL, NULL, 1, NULL, 'CONSUMIDA', 1);

-- -----------------------------------------------------------------------------
-- 7) Pedidos de prueba (S4 / BD-01).
--    Cada pedido tiene partidas con precio_unitario congelado.
--    - Pedido P-20261202-001: platillo 10 (tacos), cantidad 2, precio congelado 85.00.
--    - Pedido P-20261202-002: platillo 11 (hamburguesa), cantidad 1, más un lado de papas.
-- -----------------------------------------------------------------------------
-- Pedido 1: 2x Tacos al pastor
INSERT IGNORE INTO `pedidos` (`id`, `folio`, `estado`, `modalidad`, `canal`, `nombreCliente`, `observaciones`, `registrado_por`) VALUES
  (1, 'P-20261202-001', 'PENDIENTE', 'PARA_LLEVAR', 'MOSTRADOR', 'María', 'Sin cebolla extra', 1);

INSERT IGNORE INTO `pedidos_partidas` (`id`, `pedido_id`, `platillo_id`, `cantidad`, `precio_unitario`, `importe`, `observaciones`) VALUES
  (1, 1, 10, 2, 85.00, 170.00, 'Sin cebolla extra'),
  (2, 1, 13, 1, 20.00, 20.00, 'Agua de jamaica');

-- Pedido 2: 1x Hamburguesa sencilla + 1x Papas fritas
INSERT IGNORE INTO `pedidos` (`id`, `folio`, `estado`, `modalidad`, `canal`, `nombreCliente`, `observaciones`, `registrado_por`) VALUES
  (2, 'P-20261202-002', 'PENDIENTE', 'PARA_LLEVAR', 'MOSTRADOR', 'Carlos', 'Bien cocidas', 1);

INSERT IGNORE INTO `pedidos_partidas` (`id`, `pedido_id`, `platillo_id`, `cantidad`, `precio_unitario`, `importe`, `observaciones`) VALUES
  (3, 2, 11, 1, 65.00, 65.00, 'Bien cocidas'),
  (4, 2, 12, 1, 45.00, 45.00, '');

-- -----------------------------------------------------------------------------
-- 8) Historial de estados de pedidos (S4 / BD-01).
--    Eventos de CREACION para cada pedido.
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `pedidos_historial` (`id`, `pedido_id`, `tipo`, `estado_anterior`, `estado_nuevo`, `motivo`, `usuario_id`, `cambios`) VALUES
  (1, 1, 'CREACION', NULL, 'PENDIENTE', NULL, 1, NULL),
  (2, 2, 'CREACION', NULL, 'PENDIENTE', NULL, 1, NULL);

-- -----------------------------------------------------------------------------
-- Fin del script de datos de prueba.
-- =============================================================================
