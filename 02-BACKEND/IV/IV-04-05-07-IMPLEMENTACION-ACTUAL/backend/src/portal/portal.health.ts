import type { Database } from '../shared/database';

/**
 * Comprueba el acceso a las tablas principales de los módulos
 * financieros y de compras sin recuperar registros.
 */
export async function comprobarEsquemaOperativo(
  db: Database,
): Promise<void> {
  await db.read((cn) =>
    cn.query(`
      SELECT v.id
      FROM ventas v
      JOIN facturas f ON f.venta_id = v.id
      JOIN compras c ON 1 = 0
      LIMIT 0
    `),
  );
}