-- =============================================================================
-- verificacion.sql · Comprobaciones de integridad entre módulos.
-- Cada consulta debe devolver 0 filas. Si alguna devuelve filas, esas son las
-- inconsistencias.
-- =============================================================================

-- 1. Saldo del lote = suma de sus movimientos (BD-02)
SELECT 'saldo_lote_vs_kardex' AS chequeo, l.id AS lote_id, l.saldo, COALESCE(SUM(m.cantidad), 0) AS suma_movs
  FROM lotes l LEFT JOIN movimientos_inventario m ON m.lote_id = l.id
 GROUP BY l.id, l.saldo
HAVING l.saldo <> COALESCE(SUM(m.cantidad), 0);

-- 2. El movimiento usa el mismo ingrediente y unidad que su lote (BD-02)
SELECT 'mov_ingrediente_unidad' AS chequeo, m.id
  FROM movimientos_inventario m JOIN lotes l ON l.id = m.lote_id
 WHERE m.ingrediente_id <> l.ingrediente_id OR m.unidad <> l.unidad;

-- 3. La unidad del lote es la unidad base del ingrediente (BD-02)
SELECT 'lote_unidad_base' AS chequeo, l.id
  FROM lotes l JOIN ingredientes i ON i.id = l.ingrediente_id
 WHERE l.unidad <> i.unidad_base;

-- 4. Totales de compras (BD-02)
SELECT 'compra_total' AS chequeo, c.id, c.total, SUM(cp.cantidad * cp.costo_unitario) AS calculado
  FROM compras c JOIN compra_partidas cp ON cp.compra_id = c.id
 GROUP BY c.id, c.total
HAVING c.total <> ROUND(SUM(cp.cantidad * cp.costo_unitario), 2);

SELECT 'compra_total_recibido' AS chequeo, c.id
  FROM compras c JOIN compra_partidas cp ON cp.compra_id = c.id
 WHERE c.total_recibido IS NOT NULL
 GROUP BY c.id, c.total_recibido
HAVING c.total_recibido <> ROUND(SUM(cp.cantidad_aceptada * cp.costo_unitario), 2);

-- 5. Cada consumo de preparación apunta a una preparación existente y coincide con sus insumos (BD-01 <-> BD-02)
SELECT 'consumo_sin_preparacion' AS chequeo, m.id
  FROM movimientos_inventario m LEFT JOIN preparaciones p ON p.id = CAST(m.origen_id AS UNSIGNED)
 WHERE m.origen_tipo IN ('PREPARACION_LOTE','PREPARACION_PEDIDO')
   AND (p.id IS NULL
        OR (m.origen_tipo = 'PREPARACION_LOTE'   AND p.tipo <> 'LOTE')
        OR (m.origen_tipo = 'PREPARACION_PEDIDO' AND p.tipo <> 'PEDIDO')
        OR m.idempotency_key <> p.idempotency_key);

SELECT 'insumos_vs_consumos' AS chequeo, ic.preparacion_id, ic.ingrediente_id, ic.cantidad,
       -COALESCE(SUM(m.cantidad), 0) AS consumido
  FROM insumos_calculados ic
  JOIN preparaciones p ON p.id = ic.preparacion_id AND p.estado = 'CONSUMIDA'
  LEFT JOIN movimientos_inventario m
         ON m.origen_tipo IN ('PREPARACION_LOTE','PREPARACION_PEDIDO')
        AND m.origen_id = CAST(ic.preparacion_id AS CHAR)
        AND m.ingrediente_id = ic.ingrediente_id
 GROUP BY ic.preparacion_id, ic.ingrediente_id, ic.cantidad
HAVING ic.cantidad <> -COALESCE(SUM(m.cantidad), 0);

-- 6. La preparación usa la receta de su propio platillo (BD-01)
SELECT 'prep_receta_platillo' AS chequeo, p.id
  FROM preparaciones p JOIN recetas r ON r.id = p.receta_id
 WHERE r.platillo_id <> p.platillo_id;

-- 7. Porciones disponibles del lote = porciones - asignadas (BD-01)
SELECT 'porciones_disponibles' AS chequeo, p.id
  FROM preparaciones p LEFT JOIN preparacion_asignaciones a ON a.preparacion_id = p.id
 WHERE p.tipo = 'LOTE'
 GROUP BY p.id, p.porciones, p.porciones_disponibles
HAVING p.porciones_disponibles <> p.porciones - COALESCE(SUM(a.porciones), 0);

-- 8. Partidas de pedidos usan platillos del menú publicado de su fecha (BD-01)
SELECT 'partida_fuera_de_menu' AS chequeo, pp.id
  FROM pedidos_partidas pp
  JOIN pedidos pe ON pe.id = pp.pedido_id
  LEFT JOIN menu_fecha mf ON mf.fecha = DATE(pe.registrado_en) AND mf.estado = 'PUBLICADO'
  LEFT JOIN menu_platillos mp ON mp.menu_id = mf.id AND mp.platillo_id = pp.platillo_id AND mp.activo = 1
 WHERE mp.id IS NULL;

-- 9. Estado del pedido = último estado del historial (BD-01)
SELECT 'estado_vs_historial' AS chequeo, pe.id
  FROM pedidos pe
  JOIN pedidos_historial h ON h.pedido_id = pe.id
 WHERE h.fecha = (SELECT MAX(h2.fecha) FROM pedidos_historial h2 WHERE h2.pedido_id = pe.id)
   AND h.estado_nuevo <> pe.estado;

-- 10. Venta = suma de partidas del pedido, y venta_partidas copia exacta (BD-01 <-> BD-03)
SELECT 'venta_vs_pedido' AS chequeo, v.id
  FROM ventas v JOIN pedidos_partidas pp ON pp.pedido_id = v.pedido_id
 GROUP BY v.id, v.subtotal
HAVING v.subtotal <> SUM(pp.importe);

SELECT 'venta_partida_copia' AS chequeo, vp.id
  FROM venta_partidas vp
  JOIN ventas v ON v.id = vp.venta_id
  JOIN pedidos_partidas pp ON pp.id = vp.pedido_partida_id
 WHERE pp.pedido_id <> v.pedido_id
    OR pp.platillo_id <> vp.platillo_id
    OR pp.cantidad <> vp.cantidad
    OR pp.precio_unitario <> vp.precio_unitario;

-- 11. Estado de la venta coherente con sus pagos aplicados (BD-03)
SELECT 'venta_estado_pagos' AS chequeo, v.id, v.estado, COALESCE(SUM(pg.monto), 0) AS pagado
  FROM ventas v LEFT JOIN pagos pg ON pg.venta_id = v.id AND pg.estado = 'APLICADO'
 WHERE v.estado IN ('PENDIENTE','PARCIAL','PAGADA')
 GROUP BY v.id, v.estado, v.total
HAVING NOT (   (v.estado = 'PENDIENTE' AND COALESCE(SUM(pg.monto), 0) = 0)
            OR (v.estado = 'PARCIAL'   AND COALESCE(SUM(pg.monto), 0) > 0 AND COALESCE(SUM(pg.monto), 0) < v.total)
            OR (v.estado = 'PAGADA'    AND COALESCE(SUM(pg.monto), 0) = v.total));

-- 12. Solo se facturan ventas pagadas y con el mismo total (BD-03)
SELECT 'factura_vs_venta' AS chequeo, f.id
  FROM facturas f JOIN ventas v ON v.id = f.venta_id
 WHERE v.estado <> 'PAGADA' OR f.total <> v.total;

-- 13. Bebidas de reventa vendidas descontaron inventario (BD-03 <-> BD-02, INT-06)
SELECT 'bebida_sin_descuento' AS chequeo, v.id AS venta_id, vp.platillo_id
  FROM ventas v
  JOIN venta_partidas vp ON vp.venta_id = v.id
  JOIN platillos pl ON pl.id = vp.platillo_id AND pl.ingrediente_id IS NOT NULL
  LEFT JOIN movimientos_inventario m
         ON m.origen_tipo = 'VENTA' AND m.origen_id = CAST(v.id AS CHAR) AND m.ingrediente_id = pl.ingrediente_id
 WHERE v.estado = 'PAGADA'
 GROUP BY v.id, vp.platillo_id, vp.cantidad
HAVING -COALESCE(SUM(m.cantidad), 0) <> vp.cantidad;
