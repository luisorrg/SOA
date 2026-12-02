import type { RowDataPacket } from 'mysql2';
import type { Database } from '../shared/database';
import type { Compra, CompraDetallada, FiltroCompras, PartidaCompra, ReporteCompras } from './compras.dto';

interface CriteriosCompras {
  where: string;
  valores: (string | number)[];
}

type FilaReporteCompra = RowDataPacket & Compra & {
  conteo: string | number;
  sumaRegistrada: string;
  sumaRecibida: string;
};

// Proyección compartida entre el reporte y el detalle de compras.
const cabecera = `
  SELECT
    c.id,
    c.proveedor_id AS proveedorId,
    p.nombre AS proveedor,
    DATE_FORMAT(c.fecha, '%Y-%m-%d') AS fecha,
    c.nota_folio AS notaFolio,
    c.estado,
    c.total AS registrado,
    c.total_recibido AS recibido
  FROM compras c
  JOIN proveedores p ON p.id = c.proveedor_id
`;

/**
 * Construye los filtros mediante parámetros enlazados para evitar
 * incorporar valores externos directamente en las consultas SQL.
 */
export function construirCriteriosCompras(filtro: FiltroCompras): CriteriosCompras {
  const condiciones: string[] = [];
  const valores: (string | number)[] = [];

  const condicionesOpcionales = [
    ['c.fecha >= ?', filtro.desde],
    ['c.fecha <= ?', filtro.hasta],
    ['c.proveedor_id = ?', filtro.proveedorId],
    ['c.estado = ?', filtro.estado],
  ] as const;

  for (const [condicion, valor] of condicionesOpcionales) {
    if (valor !== undefined) {
      condiciones.push(condicion);
      valores.push(valor);
    }
  }

  return {
    where: condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : '',
    valores,
  };
}

/**
 * Consulta las compras paginadas y calcula los importes acumulados
 * sobre el conjunto completo de registros filtrados.
 */
export async function consultarCompras(
  db: Database,
  filtro: FiltroCompras,
  criterios: CriteriosCompras,
): Promise<ReporteCompras> {
  const { where, valores } = criterios;

  // Limita el ordenamiento a las columnas admitidas por la API.
  const columna = {
    fecha: 'fecha',
    registrado: 'registrado',
    recibido: 'recibido',
  }[filtro.orden];

  const direccion = filtro.direccion === 'asc' ? 'ASC' : 'DESC';
  const desplazamiento = (filtro.pagina - 1) * filtro.limite;

  // La página y los totales utilizan la misma instantánea de lectura.
  const consulta = `
    WITH filtradas AS (
      ${cabecera}
      ${where}
    ),
    pagina AS (
      SELECT *
      FROM filtradas
      ORDER BY ${columna} ${direccion}, id ${direccion}
      LIMIT ? OFFSET ?
    ),
    totales AS (
      SELECT
        COUNT(*) AS conteo,
        COALESCE(SUM(registrado), 0.00) AS sumaRegistrada,
        COALESCE(SUM(recibido), 0.00) AS sumaRecibida
      FROM filtradas
    )
    SELECT pagina.*, totales.*
    FROM totales
    LEFT JOIN pagina ON TRUE
    ORDER BY pagina.${columna} ${direccion}, pagina.id ${direccion}
  `;

  return db.read(async (cn) => {
    const [filas] = await cn.execute<FilaReporteCompra[]>(consulta, [
      ...valores,
      String(filtro.limite),
      String(desplazamiento),
    ]);

    const { conteo, sumaRegistrada, sumaRecibida } = filas[0];

    // Excluye las filas vacías sin perder los totales del reporte.
    const datos = filas
      .filter((fila) => fila.id !== null)
      .map((fila) => ({
        id: fila.id,
        fecha: fila.fecha,
        proveedorId: fila.proveedorId,
        proveedor: fila.proveedor,
        notaFolio: fila.notaFolio,
        estado: fila.estado,
        registrado: fila.registrado,
        recibido: fila.recibido,
      }));

    return {
      datos,
      pagina: filtro.pagina,
      limite: filtro.limite,
      total: Number(conteo),
      totales: {
        registrado: sumaRegistrada,
        recibido: sumaRecibida,
      },
    };
  });
}

/**
 * Recupera la cabecera y las partidas de una compra dentro de una
 * misma transacción para mantener la consistencia de la información.
 */
export async function consultarDetalleCompra(db: Database, id: number): Promise<CompraDetallada | null> {
  return db.transaction(async (cn) => {
    const [compras] = await cn.execute<(RowDataPacket & Compra)[]>(
      `${cabecera} WHERE c.id = ?`,
      [id],
    );

    const compra = compras[0];

    if (!compra) {
      return null;
    }

    const [partidas] = await cn.execute<(RowDataPacket & PartidaCompra)[]>(
      `SELECT
        cp.id,
        cp.ingrediente_id AS ingredienteId,
        i.nombre AS ingrediente,
        cp.unidad,
        cp.cantidad,
        cp.costo_unitario AS costoUnitario,
        cp.cantidad_aceptada AS cantidadAceptada,
        cp.cantidad_rechazada AS cantidadRechazada,
        cp.motivo_rechazo AS motivoRechazo
      FROM compra_partidas cp
      JOIN ingredientes i ON i.id = cp.ingrediente_id
      WHERE cp.compra_id = ?
      ORDER BY cp.id`,
      [id],
    );

    return {
      ...compra,
      partidas,
    };
  });
}