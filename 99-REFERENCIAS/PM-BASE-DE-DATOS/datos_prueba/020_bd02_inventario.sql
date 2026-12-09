-- =============================================================================
-- Datos de prueba 020 · BD-02 · ingredientes, proveedores, compras, lotes,
-- movimientos y conteos.
--
-- Los saldos cuadran: para cada lote, lotes.saldo = SUM(movimientos.cantidad).
-- Los consumos corresponden a las preparaciones 60, 61, 62 (BD-01) y a la
-- venta 1 (BD-03, bebida de reventa), con las mismas llaves de idempotencia.
-- =============================================================================
SET NAMES utf8mb4;

INSERT IGNORE INTO `ingredientes`
  (`id`, `nombre`, `unidad_base`, `controla_caducidad`, `existencia_minima`, `es_bebida`, `activo`) VALUES
  (1,  'Tortilla',               'pza', 1, 100.000, 0, 1),
  (2,  'Pan de hamburguesa',     'pza', 1,  30.000, 0, 1),
  (3,  'Papa',                   'kg',  0,   5.000, 0, 1),
  (4,  'Carne de cerdo',         'kg',  1,   3.000, 0, 1),
  (5,  'Carne molida de res',    'kg',  1,   3.000, 0, 1),
  (6,  'Maíz pozolero',          'kg',  0,   4.000, 0, 1),
  (7,  'Jitomate',               'kg',  1,   3.000, 0, 1),
  (8,  'Cebolla',                'kg',  0,   2.000, 0, 1),
  (9,  'Chile guajillo',         'kg',  0,   1.000, 0, 1),
  (10, 'Aceite vegetal',         'l',   0,   3.000, 0, 1),
  (11, 'Sal',                    'kg',  0,   1.000, 0, 1),
  (12, 'Lechuga',                'kg',  1,   1.500, 0, 1),
  (13, 'Queso amarillo',         'kg',  1,   1.000, 0, 1),
  (14, 'Agua purificada',        'l',   0,  20.000, 0, 1),
  (15, 'Nopales',                'kg',  1,   2.000, 0, 1),
  (16, 'Chicharrón de cerdo',    'kg',  1,   2.000, 0, 1),
  (17, 'Refresco lata 355ml',    'pza', 1,  24.000, 1, 1),
  (18, 'Agua embotellada 600ml', 'pza', 1,  24.000, 1, 1);

INSERT IGNORE INTO `proveedores` (`id`, `nombre`, `telefono`, `direccion`, `activo`) VALUES
  (1, 'Carnicería El Buen Corte',       '668-812-3401', 'Mercado Zona 30, Local 14', 1),
  (2, 'Frutas y Verduras La Huerta',    '668-815-7890', 'Av. Independencia #420',    1),
  (3, 'Abarrotes y Lácteos Del Valle',  '668-818-2211', 'Blvd. Rosales #815',        1),
  (4, 'Tortillería La Espiga',          '668-811-0945', 'Calle Zaragoza #112',       1),
  (5, 'Distribuidora de Bebidas Norte', '668-824-5500', 'Parque Industrial Sur B-4', 1);

INSERT IGNORE INTO `proveedor_ingredientes` (`proveedor_id`, `ingrediente_id`) VALUES
  (1, 4), (1, 5), (1, 16),
  (2, 3), (2, 7), (2, 8), (2, 12), (2, 15),
  (3, 6), (3, 9), (3, 10), (3, 11), (3, 13),
  (4, 1), (4, 2),
  (5, 14), (5, 17), (5, 18);

-- total = SUM(cantidad * costo_unitario); total_recibido = SUM(cantidad_aceptada * costo_unitario)
INSERT IGNORE INTO `compras`
  (`id`, `proveedor_id`, `fecha`, `nota_folio`, `estado`, `total`, `total_recibido`, `recibida_en`, `registrado_por`, `recibido_por`) VALUES
  (1, 1, '2026-11-28', 'REM-4501', 'RECIBIDA',         1680.00, 1680.00, '2026-11-28 08:30:00.000', 1, 1),
  (2, 2, '2026-11-29', 'NOT-882',  'RECIBIDA_PARCIAL',  430.00,  387.00, '2026-11-29 09:00:00.000', 1, 1),
  (3, 3, '2026-11-30', 'FAC-109',  'REGISTRADA',        540.00,    NULL, NULL,                      1, NULL);

INSERT IGNORE INTO `compra_partidas`
  (`id`, `compra_id`, `ingrediente_id`, `cantidad`, `unidad`, `costo_unitario`, `cantidad_aceptada`, `cantidad_rechazada`, `motivo_rechazo`) VALUES
  (1, 1,  4,  8.000, 'kg', 120.00, 8.000, 0.000, NULL),
  (2, 1,  5,  6.000, 'kg', 120.00, 6.000, 0.000, NULL),
  (3, 2,  7, 10.000, 'kg',  25.00, 9.000, 1.000, '1 kg de jitomate magullado'),
  (4, 2,  3, 10.000, 'kg',  18.00, 9.000, 1.000, '1 kg de papa en mal estado'),
  (5, 3, 10,  5.000, 'l',   48.00,  NULL,  NULL, NULL),
  (6, 3, 13,  2.000, 'kg', 150.00,  NULL,  NULL, NULL);

-- Saldos finales (después de todos los movimientos de abajo).
INSERT IGNORE INTO `lotes`
  (`id`, `ingrediente_id`, `compra_id`, `codigo`, `fecha_caducidad`, `saldo`, `unidad`, `costo_unitario`, `estado`, `recibido_en`) VALUES
  (1,   4, NULL, 'LOT-CER-01', '2026-12-03',   0.500, 'kg', 118.00, 'UTILIZABLE', '2026-11-25 08:15:00.000'),
  (2,   4,    1, 'LOT-CER-02', '2026-12-08',   8.000, 'kg', 120.00, 'UTILIZABLE', '2026-11-28 08:30:00.000'),
  (3,   5,    1, 'LOT-RES-01', '2026-12-06',   5.850, 'kg', 120.00, 'UTILIZABLE', '2026-11-28 08:30:00.000'),
  (4,   7,    2, 'LOT-JIT-01', '2026-12-04',   7.000, 'kg',  25.00, 'UTILIZABLE', '2026-11-29 09:00:00.000'),
  (5,   3,    2, 'LOT-PAP-01', NULL,           8.750, 'kg',  18.00, 'UTILIZABLE', '2026-11-29 09:00:00.000'),
  (6,  13, NULL, 'LOT-QUE-01', '2026-12-01',   1.200, 'kg', 145.00, 'POR_VENCER', '2026-11-22 09:00:00.000'),
  (7,  13, NULL, 'LOT-QUE-00', '2026-11-28',   0.500, 'kg', 145.00, 'VENCIDO',    '2026-11-18 09:00:00.000'),
  (8,   8, NULL, 'LOT-CEB-01', NULL,           4.500, 'kg',  22.00, 'UTILIZABLE', '2026-11-27 08:00:00.000'),
  (9,   9, NULL, 'LOT-CHI-01', NULL,           1.700, 'kg', 160.00, 'UTILIZABLE', '2026-11-27 08:00:00.000'),
  (10,  1, NULL, 'LOT-TOR-01', '2026-12-02', 200.000, 'pza',  1.20, 'UTILIZABLE', '2026-11-29 07:30:00.000'),
  (11,  2, NULL, 'LOT-PAN-01', '2026-12-04',  59.000, 'pza',  4.50, 'UTILIZABLE', '2026-11-29 07:30:00.000'),
  (12, 11, NULL, 'LOT-SAL-01', NULL,           3.000, 'kg',  15.00, 'UTILIZABLE', '2026-11-20 08:00:00.000'),
  (13, 10, NULL, 'LOT-ACE-01', NULL,           5.950, 'l',   46.00, 'UTILIZABLE', '2026-11-25 08:00:00.000'),
  (14, 17, NULL, 'LOT-REF-01', '2027-03-15',  47.000, 'pza', 11.50, 'UTILIZABLE', '2026-11-26 10:00:00.000');

INSERT IGNORE INTO `movimientos_inventario`
  (`id`, `tipo`, `lote_id`, `ingrediente_id`, `cantidad`, `unidad`, `saldo_anterior`, `saldo_nuevo`,
   `origen_tipo`, `origen_id`, `motivo`, `usuario_id`, `autorizado_por`, `idempotency_key`, `fecha`) VALUES
  -- Inventario inicial de lotes que no vienen de una compra registrada
  (1,  'ENTRADA',  1,  4,   2.300, 'kg',  0.000,   2.300, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-25 08:15:00.000'),
  (2,  'ENTRADA',  6, 13,   1.200, 'kg',  0.000,   1.200, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-22 09:00:00.000'),
  (3,  'ENTRADA',  7, 13,   0.500, 'kg',  0.000,   0.500, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-18 09:00:00.000'),
  (4,  'ENTRADA',  8,  8,   5.000, 'kg',  0.000,   5.000, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-27 08:00:00.000'),
  (5,  'ENTRADA',  9,  9,   2.000, 'kg',  0.000,   2.000, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-27 08:00:00.000'),
  (6,  'ENTRADA', 10,  1, 200.000, 'pza', 0.000, 200.000, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-29 07:30:00.000'),
  (7,  'ENTRADA', 11,  2,  60.000, 'pza', 0.000,  60.000, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-29 07:30:00.000'),
  (8,  'ENTRADA', 12, 11,   3.000, 'kg',  0.000,   3.000, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-20 08:00:00.000'),
  (9,  'ENTRADA', 13, 10,   6.000, 'l',   0.000,   6.000, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-25 08:00:00.000'),
  (10, 'ENTRADA', 14, 17,  48.000, 'pza', 0.000,  48.000, 'INVENTARIO_INICIAL', 'INICIAL', 'Inventario inicial', 1, 1, NULL, '2026-11-26 10:00:00.000'),
  -- Recepción de compras (solo la cantidad aceptada entra al lote, RN-20)
  (11, 'ENTRADA',  2,  4,   8.000, 'kg',  0.000,   8.000, 'RECEPCION', '1', NULL, 1, NULL, 'recepcion-compra-1', '2026-11-28 08:30:00.000'),
  (12, 'ENTRADA',  3,  5,   6.000, 'kg',  0.000,   6.000, 'RECEPCION', '1', NULL, 1, NULL, 'recepcion-compra-1', '2026-11-28 08:30:00.000'),
  (13, 'ENTRADA',  4,  7,   9.000, 'kg',  0.000,   9.000, 'RECEPCION', '2', NULL, 1, NULL, 'recepcion-compra-2', '2026-11-29 09:00:00.000'),
  (14, 'ENTRADA',  5,  3,   9.000, 'kg',  0.000,   9.000, 'RECEPCION', '2', NULL, 1, NULL, 'recepcion-compra-2', '2026-11-29 09:00:00.000'),
  -- Merma autorizada
  (15, 'MERMA',    1,  4,  -0.300, 'kg',  2.300,   2.000, 'MERMA', 'M-0001', 'Recorte no aprovechable', 3, 1, 'merma-0001', '2026-11-29 16:40:00.000'),
  -- INT-01 · Preparación LOTE 60 (Tacos al pastor, receta 50, 40 porciones), FEFO
  (16, 'CONSUMO',  1,  4,  -1.500, 'kg',  2.000,   0.500, 'PREPARACION_LOTE', '60', NULL, 3, NULL, 'prep-60', '2026-12-01 08:00:00.000'),
  (17, 'CONSUMO',  4,  7,  -2.000, 'kg',  9.000,   7.000, 'PREPARACION_LOTE', '60', NULL, 3, NULL, 'prep-60', '2026-12-01 08:00:00.000'),
  (18, 'CONSUMO',  8,  8,  -0.500, 'kg',  5.000,   4.500, 'PREPARACION_LOTE', '60', NULL, 3, NULL, 'prep-60', '2026-12-01 08:00:00.000'),
  (19, 'CONSUMO',  9,  9,  -0.300, 'kg',  2.000,   1.700, 'PREPARACION_LOTE', '60', NULL, 3, NULL, 'prep-60', '2026-12-01 08:00:00.000'),
  -- INT-01 · Preparación PEDIDO 61 (Hamburguesa, receta 51: 150 g carne -> 0.150 kg)
  (20, 'CONSUMO',  3,  5,  -0.150, 'kg',  6.000,   5.850, 'PREPARACION_PEDIDO', '61', NULL, 3, NULL, 'prep-61', '2026-12-01 12:20:00.000'),
  (21, 'CONSUMO', 11,  2,  -1.000, 'pza',60.000,  59.000, 'PREPARACION_PEDIDO', '61', NULL, 3, NULL, 'prep-61', '2026-12-01 12:20:00.000'),
  -- INT-01 · Preparación PEDIDO 62 (Papas fritas, receta 52: 50 ml aceite -> 0.050 l)
  (22, 'CONSUMO',  5,  3,  -0.250, 'kg',  9.000,   8.750, 'PREPARACION_PEDIDO', '62', NULL, 3, NULL, 'prep-62', '2026-12-01 12:21:00.000'),
  (23, 'CONSUMO', 13, 10,  -0.050, 'l',   6.000,   5.950, 'PREPARACION_PEDIDO', '62', NULL, 3, NULL, 'prep-62', '2026-12-01 12:21:00.000'),
  -- INT-06 · Venta 1 con bebida de reventa (platillo 22 -> ingrediente 17)
  (24, 'CONSUMO', 14, 17,  -1.000, 'pza',48.000,  47.000, 'VENTA', '1', NULL, 2, NULL, 'venta-1-bebidas', '2026-12-01 13:10:00.000');

INSERT IGNORE INTO `conteos` (`id`, `registrado_por`, `fecha`, `observaciones`, `estado`) VALUES
  (1, 1, '2026-11-29 17:05:00.000', 'Revisión de cierre semanal de cámara fría', 'REGISTRADO');

-- Saldos del sistema a la hora del conteo (después de la merma, antes de las preparaciones).
INSERT IGNORE INTO `conteo_lineas` (`id`, `conteo_id`, `lote_id`, `saldo_sistema`, `cantidad_contada`, `diferencia`) VALUES
  (1, 1, 1, 2.000, 2.000,  0.000),
  (2, 1, 3, 6.000, 5.950, -0.050);

INSERT IGNORE INTO `idempotency_keys` (`llave`, `operacion`, `request_hash`, `response_status`, `response_body`, `creado_en`) VALUES
  ('recepcion-compra-1', 'RECEPCION', SHA2('{"compraId":1}', 256), 201, '{"compraId":1,"estado":"RECIBIDA","lotes":[2,3]}', '2026-11-28 08:30:00.000'),
  ('recepcion-compra-2', 'RECEPCION', SHA2('{"compraId":2}', 256), 201, '{"compraId":2,"estado":"RECIBIDA_PARCIAL","lotes":[4,5]}', '2026-11-29 09:00:00.000'),
  ('merma-0001',         'MERMA',     SHA2('{"loteId":1,"cantidad":0.3}', 256), 201, '{"movimientoId":15}', '2026-11-29 16:40:00.000'),
  ('prep-60',            'CONSUMO',   SHA2('{"preparacionId":60}', 256), 201, '{"estado":"CONSUMIDA","movimientos":[16,17,18,19]}', '2026-12-01 08:00:00.000'),
  ('prep-61',            'CONSUMO',   SHA2('{"preparacionId":61}', 256), 201, '{"estado":"CONSUMIDA","movimientos":[20,21]}', '2026-12-01 12:20:00.000'),
  ('prep-62',            'CONSUMO',   SHA2('{"preparacionId":62}', 256), 201, '{"estado":"CONSUMIDA","movimientos":[22,23]}', '2026-12-01 12:21:00.000'),
  ('venta-1-bebidas',    'CONSUMO',   SHA2('{"ventaId":1}', 256), 201, '{"estado":"CONSUMIDA","movimientos":[24]}', '2026-12-01 13:10:00.000');
