CREATE TABLE IF NOT EXISTS factura_cancelaciones (
  factura_id INT UNSIGNED NOT NULL PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  motivo VARCHAR(255) NOT NULL,
  cancelada_en DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (factura_id) REFERENCES facturas (id) ON DELETE RESTRICT,
  FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Usa el nombre disponible al migrar exclusivamente para las partidas sin copia.
INSERT INTO documento_descripciones (factura_id, venta_partida_id, nombre)
SELECT f.id, vp.id, p.nombre
FROM facturas f
JOIN venta_partidas vp ON vp.venta_id = f.venta_id
JOIN platillos p ON p.id = vp.platillo_id
LEFT JOIN documento_descripciones dd ON dd.factura_id = f.id AND dd.venta_partida_id = vp.id
WHERE f.estado <> 'BORRADOR' AND dd.venta_partida_id IS NULL;

INSERT INTO documento_descripciones (comprobante_id, venta_partida_id, nombre)
SELECT c.id, vp.id, p.nombre
FROM comprobantes c
JOIN venta_partidas vp ON vp.venta_id = c.venta_id
JOIN platillos p ON p.id = vp.platillo_id
LEFT JOIN documento_descripciones dd ON dd.comprobante_id = c.id AND dd.venta_partida_id = vp.id
WHERE dd.venta_partida_id IS NULL;
