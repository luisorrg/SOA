/**
 * Clasificación de lotes (IV-01). Se calcula en cada consulta a partir de la
 * fecha de caducidad y del saldo, para que un lote que venció anoche no siga
 * apareciendo como UTILIZABLE solo porque `lotes.estado` no se ha actualizado.
 *
 * Reglas (PENDIENTES de confirmar con el cliente en DA-02, ver README):
 *   AGOTADO     saldo = 0
 *   VENCIDO     fecha_caducidad < hoy       (el día de la fecha aún es utilizable)
 *   POR_VENCER  fecha_caducidad <= hoy + DIAS_POR_VENCER
 *   UTILIZABLE  cualquier otro caso (incluye lotes sin fecha de caducidad)
 */
export const ESTADOS_LOTE = ['UTILIZABLE', 'POR_VENCER', 'VENCIDO', 'AGOTADO'] as const;
export type EstadoLote = (typeof ESTADOS_LOTE)[number];

export function diasPorVencer(): number {
  const n = Number(process.env.DIAS_POR_VENCER ?? 3);
  return Number.isInteger(n) && n >= 0 && n <= 365 ? n : 3;
}

/** Subconsulta con todas las columnas de `lotes` más `estado_calculado`. */
export function lotesCalculadosSql(): string {
  return `(
    SELECT l.*,
           CASE
             WHEN l.saldo <= 0 THEN 'AGOTADO'
             WHEN l.fecha_caducidad IS NOT NULL AND l.fecha_caducidad < CURDATE() THEN 'VENCIDO'
             WHEN l.fecha_caducidad IS NOT NULL
                  AND l.fecha_caducidad <= DATE_ADD(CURDATE(), INTERVAL ${diasPorVencer()} DAY) THEN 'POR_VENCER'
             ELSE 'UTILIZABLE'
           END AS estado_calculado
      FROM lotes l
  )`;
}

/** SELECT de lotes tal como los devuelve la API (camelCase); el alias de la tabla es `e`. */
export function selectLote(): string {
  return `
  SELECT e.id,
         e.ingrediente_id                            AS ingredienteId,
         i.nombre                                    AS ingrediente,
         e.codigo,
         DATE_FORMAT(e.fecha_caducidad, '%Y-%m-%d')  AS fechaCaducidad,
         DATEDIFF(e.fecha_caducidad, CURDATE())      AS diasParaCaducar,
         e.saldo,
         e.unidad,
         e.costo_unitario                            AS costoUnitario,
         e.estado_calculado                          AS estado,
         e.estado                                    AS estadoRegistrado,
         e.compra_id                                 AS compraId,
         e.recibido_en                               AS recibidoEn,
         (e.estado_calculado IN ('UTILIZABLE','POR_VENCER')) AS utilizable
    FROM ${lotesCalculadosSql()} e
    INNER JOIN ingredientes i ON i.id = e.ingrediente_id`;
}

/** Orden FEFO: primero lo que caduca antes; los lotes sin fecha, al final. */
export const ORDEN_FEFO = 'e.fecha_caducidad IS NULL, e.fecha_caducidad ASC, e.recibido_en ASC, e.id ASC';

export function aLote(row: any) {
  return { ...row, utilizable: Boolean(row.utilizable) };
}
