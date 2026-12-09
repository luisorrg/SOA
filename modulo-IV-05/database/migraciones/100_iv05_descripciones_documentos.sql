CREATE TABLE IF NOT EXISTS documento_descripciones (
  factura_id INT UNSIGNED NULL,
  comprobante_id INT UNSIGNED NULL,
  venta_partida_id INT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  UNIQUE KEY (factura_id, venta_partida_id),
  UNIQUE KEY (comprobante_id, venta_partida_id),
  FOREIGN KEY (factura_id) REFERENCES facturas (id) ON DELETE CASCADE,
  FOREIGN KEY (comprobante_id) REFERENCES comprobantes (id) ON DELETE CASCADE,
  CHECK ((factura_id IS NULL) <> (comprobante_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
