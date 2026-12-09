-- =============================================================================
-- Datos de prueba 040 · BD-03 · ventas, pagos, comprobantes y facturas
--   Venta 1 -> pedido 3 (ENTREGADO): pagada en efectivo, ticket y factura.
--   Venta 2 -> pedido 2 (EN_PREPARACION): pago parcial con tarjeta.
--   El pedido 1 todavía no tiene venta.
-- Importes copiados de pedidos_partidas (precios congelados, RN-06).
-- =============================================================================
SET NAMES utf8mb4;

INSERT IGNORE INTO `ventas`
  (`id`, `folio`, `pedido_id`, `cliente_id`, `usuario_id`, `subtotal`, `descuento`, `impuestos`, `total`, `estado`, `observaciones`, `vendido_en`) VALUES
  (1, 'V-20261201-0001', 3, 1,    2, 110.00, 0.00, 0.00, 110.00, 'PAGADA',  NULL, '2026-12-01 13:10:00.000'),
  (2, 'V-20261201-0002', 2, NULL, 2, 110.00, 0.00, 0.00, 110.00, 'PARCIAL', 'Anticipo con tarjeta', '2026-12-01 12:15:00.000');

INSERT IGNORE INTO `venta_partidas` (`id`, `venta_id`, `pedido_partida_id`, `platillo_id`, `cantidad`, `precio_unitario`, `importe`) VALUES
  (1, 1, 5, 10, 1, 85.00, 85.00),
  (2, 1, 6, 22, 1, 25.00, 25.00),
  (3, 2, 3, 11, 1, 65.00, 65.00),
  (4, 2, 4, 12, 1, 45.00, 45.00);

INSERT IGNORE INTO `pagos` (`id`, `folio`, `venta_id`, `usuario_id`, `metodo`, `monto`, `referencia`, `estado`, `pagado_en`) VALUES
  (1, 'PAG-20261201-0001', 1, 2, 'EFECTIVO', 110.00, 'Caja-01',    'APLICADO', '2026-12-01 13:10:00.000'),
  (2, 'PAG-20261201-0002', 2, 2, 'TARJETA',   50.00, 'AUT-552301', 'APLICADO', '2026-12-01 12:15:00.000');

INSERT IGNORE INTO `comprobantes` (`id`, `folio`, `venta_id`, `pago_id`, `usuario_id`, `tipo`, `monto`, `contenido_json`, `estado`, `emitido_en`) VALUES
  (1, 'T-20261201-0001', 1, 1, 2, 'TICKET', 110.00, '{"nota":"Consumo en mostrador"}', 'EMITIDO', '2026-12-01 13:10:00.000'),
  (2, 'T-20261201-0002', 2, 2, 2, 'RECIBO',  50.00, '{"nota":"Anticipo"}',            'EMITIDO', '2026-12-01 12:15:00.000');

INSERT IGNORE INTO `facturas`
  (`id`, `folio`, `venta_id`, `cliente_id`, `usuario_id`, `rfc_receptor`, `razon_social`, `uso_cfdi`, `subtotal`, `impuestos`, `total`, `estado`) VALUES
  (1, 'FAC-20261201-0001', 1, 1, 1, 'HEMC900101ABC', 'Carlos Hernández', 'G03', 110.00, 0.00, 110.00, 'BORRADOR');
