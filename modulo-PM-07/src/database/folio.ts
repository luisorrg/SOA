import type { PoolConnection, RowDataPacket } from 'mysql2/promise';

// Tablas con columna `folio` en formato PREFIJO-YYYYMMDD-NNNN.
type TablaFolio = 'ventas' | 'pagos' | 'comprobantes' | 'facturas';

/**
 * Genera el siguiente folio del día, p. ej. V-20261201-0003.
 * Debe llamarse dentro de una transacción; si dos cajas generan el mismo
 * folio a la vez, el UNIQUE de la tabla rechaza el segundo (ER_DUP_ENTRY).
 */
export async function siguienteFolio(
  conn: PoolConnection,
  tabla: TablaFolio,
  prefijo: string,
  fecha = new Date(),
): Promise<string> {
  const dia =
    String(fecha.getFullYear()) +
    String(fecha.getMonth() + 1).padStart(2, '0') +
    String(fecha.getDate()).padStart(2, '0');
  const base = `${prefijo}-${dia}-`;

  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT MAX(CAST(SUBSTRING(folio, ?) AS UNSIGNED)) AS ultimo
       FROM ${tabla}
      WHERE folio LIKE ?
      FOR UPDATE`,
    [base.length + 1, `${base}%`],
  );

  const siguiente = Number(rows[0]?.ultimo ?? 0) + 1;
  return base + String(siguiente).padStart(4, '0');
}
