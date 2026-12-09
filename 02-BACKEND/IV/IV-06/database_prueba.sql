CREATE DATABASE IF NOT EXISTS cocina_economica;
USE cocina_economica;

CREATE TABLE IF NOT EXISTS ventas (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  folio VARCHAR(20) NOT NULL UNIQUE,
  pedido_id INT UNSIGNED NULL,
  cliente_id INT UNSIGNED NULL,
  usuario_id INT UNSIGNED NULL,
  subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  descuento DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  impuestos DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  estado ENUM('PENDIENTE', 'PARCIAL', 'PAGADA', 'CANCELADA', 'REEMBOLSADA') NOT NULL DEFAULT 'PENDIENTE',
  observaciones TEXT NULL,
  vendido_en DATETIME(3) NOT NULL,
  creado_en DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX idx_ventas_vendido_en (vendido_en),
  INDEX idx_ventas_estado (estado)
);

CREATE TABLE IF NOT EXISTS venta_partidas (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  venta_id INT UNSIGNED NOT NULL,
  pedido_partida_id INT UNSIGNED NULL,
  platillo_id INT UNSIGNED NULL,
  cantidad DECIMAL(10, 2) NOT NULL,
  precio_unitario DECIMAL(10, 2) NOT NULL,
  importe DECIMAL(10, 2) NOT NULL,
  CONSTRAINT fk_venta_partidas_ventas
    FOREIGN KEY (venta_id) REFERENCES ventas(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pagos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  folio VARCHAR(20) NOT NULL UNIQUE,
  venta_id INT UNSIGNED NOT NULL,
  usuario_id INT UNSIGNED NULL,
  metodo ENUM('EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'OTRO') NOT NULL,
  monto DECIMAL(10, 2) NOT NULL,
  referencia VARCHAR(100) NULL,
  estado ENUM('APLICADO', 'PENDIENTE', 'RECHAZADO', 'REEMBOLSADO') NOT NULL DEFAULT 'PENDIENTE',
  observaciones TEXT NULL,
  pagado_en DATETIME(3) NULL,
  creado_en DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_pagos_ventas
    FOREIGN KEY (venta_id) REFERENCES ventas(id)
    ON DELETE CASCADE,
  INDEX idx_pagos_venta_estado (venta_id, estado)
);

INSERT INTO ventas
  (id, folio, pedido_id, cliente_id, usuario_id, subtotal, descuento, impuestos, total, estado, observaciones, vendido_en)
VALUES
  (1, 'V-20261201-0001', 1001, 201, 10, 100.00, 0.00, 0.00, 100.00, 'PAGADA', 'Venta pagada en efectivo', '2026-12-01 09:15:00.000'),
  (2, 'V-20261201-0002', 1002, 202, 10, 200.00, 10.00, 15.20, 205.20, 'PARCIAL', 'Abono parcial con tarjeta', '2026-12-01 10:30:00.000'),
  (3, 'V-20261201-0003', 1003, 203, 11, 250.00, 0.00, 20.00, 270.00, 'PAGADA', 'Pago dividido entre dos métodos', '2026-12-01 12:45:00.000'),
  (4, 'V-20261201-0004', 1004, 204, 11, 80.00, 0.00, 0.00, 80.00, 'PENDIENTE', 'El intento de pago fue rechazado', '2026-12-01 14:10:00.000'),
  (5, 'V-20261201-0005', 1005, 205, 12, 50.00, 0.00, 0.00, 50.00, 'CANCELADA', 'Venta cancelada', '2026-12-01 16:20:00.000'),
  (6, 'V-20261130-0001', 1006, 206, 12, 120.00, 0.00, 0.00, 120.00, 'PAGADA', 'Venta fuera del rango solicitado', '2026-11-30 18:00:00.000');

INSERT INTO venta_partidas
  (id, venta_id, pedido_partida_id, platillo_id, cantidad, precio_unitario, importe)
VALUES
  (1, 1, 2001, 501, 1.00, 100.00, 100.00),
  (2, 2, 2002, 502, 1.00, 200.00, 200.00),
  (3, 3, 2003, 503, 2.00, 125.00, 250.00),
  (4, 4, 2004, 504, 1.00, 80.00, 80.00),
  (5, 5, 2005, 505, 1.00, 50.00, 50.00),
  (6, 6, 2006, 506, 1.00, 120.00, 120.00);

INSERT INTO pagos
  (id, folio, venta_id, usuario_id, metodo, monto, referencia, estado, observaciones, pagado_en)
VALUES
  (1, 'PAG-20261201-0001', 1, 10, 'EFECTIVO', 100.00, NULL, 'APLICADO', 'Pago completo', '2026-12-01 09:16:00.000'),
  (2, 'PAG-20261201-0002', 2, 10, 'TARJETA', 75.00, 'TXN-20261201-002', 'APLICADO', 'Abono parcial', '2026-12-01 10:32:00.000'),
  (3, 'PAG-20261201-0003', 3, 11, 'EFECTIVO', 120.00, NULL, 'APLICADO', 'Primera parte del pago', '2026-12-01 12:46:00.000'),
  (4, 'PAG-20261201-0004', 3, 11, 'TRANSFERENCIA', 150.00, 'TRX-20261201-004', 'APLICADO', 'Segunda parte del pago', '2026-12-01 12:47:00.000'),
  (5, 'PAG-20261201-0005', 4, 11, 'TARJETA', 80.00, 'TXN-RECHAZADA-005', 'RECHAZADO', 'Transacción declinada', NULL),
  (6, 'PAG-20261130-0001', 6, 12, 'EFECTIVO', 120.00, NULL, 'APLICADO', 'Pago del día anterior', '2026-11-30 18:02:00.000');
