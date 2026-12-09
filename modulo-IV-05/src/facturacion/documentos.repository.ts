import { Injectable, NotFoundException } from '@nestjs/common';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { Documento, DocumentoDetallado, FiltroDocumentos, ListaDocumentos, NuevoComprobante, PartidaDocumento, TipoComprobante, leyendaInterna } from './facturacion.dto';

export type Coleccion = 'facturas' | 'comprobantes';

const columnaDocumento = {
  facturas: 'factura_id',
  comprobantes: 'comprobante_id',
} satisfies Record<Coleccion, string>;

type VentaBloqueada = { id: number; estado: string; total: string };
type PagoBloqueado = { estado: string; monto: string; ventaId: number };
type ComprobantePrevio = { id: number; tipo: TipoComprobante; pagoId: number | null };
type FacturaBloqueada = { id: number; estado: 'BORRADOR' | 'EMITIDA' | 'CANCELADA' };

// Unifica los campos de facturas y comprobantes para utilizar un contrato común.
const proyecciones = {
  facturas: `'FACTURA' AS tipo, NULL AS pagoId, d.total AS monto, COALESCE(d.emitida_en, d.creado_en) AS fecha`,
  comprobantes: 'd.tipo, d.pago_id AS pagoId, d.monto, d.emitido_en AS fecha',
} satisfies Record<Coleccion, string>;

function consultaDocumento(coleccion: Coleccion, extra = '') {
  return `SELECT d.id, d.folio, d.venta_id AS ventaId, v.folio AS ventaFolio, d.estado,
    ${proyecciones[coleccion]} ${extra}
    FROM ${coleccion} d JOIN ventas v ON v.id = d.venta_id`;
}

@Injectable()
export class DocumentosRepository {
  // Recupera los documentos paginados y el total de registros del filtro.
  async lista(cn: PoolConnection, coleccion: Coleccion, filtro: FiltroDocumentos): Promise<ListaDocumentos> {
    const where = filtro.ventaId === undefined ? '' : ' WHERE d.venta_id = ?';
    const valores = filtro.ventaId === undefined ? [] : [filtro.ventaId];

    const [conteo] = await cn.execute<(RowDataPacket & { total: number | string })[]>(
      `SELECT COUNT(*) AS total FROM ${coleccion} d${where}`,
      valores,
    );

    const [documentos] = await cn.execute<(RowDataPacket & Omit<Documento, 'leyenda'>)[]>(
      `${consultaDocumento(coleccion)}${where} ORDER BY d.id DESC LIMIT ? OFFSET ?`,
      [...valores, String(filtro.limite), String((filtro.pagina - 1) * filtro.limite)],
    );

    return {
      datos: documentos.map((doc) => ({ ...doc, leyenda: leyendaInterna })),
      total: Number(conteo[0].total),
      pagina: filtro.pagina,
      limite: filtro.limite,
    };
  }

  // Recupera el documento, los importes de la venta y sus partidas.
  async detalle(cn: PoolConnection, coleccion: Coleccion, id: number): Promise<DocumentoDetallado> {
    const [documentos] = await cn.execute<(RowDataPacket & Omit<DocumentoDetallado, 'leyenda' | 'partidas'>)[]>(
      `${consultaDocumento(coleccion, ', v.subtotal, v.descuento, v.impuestos, v.total AS totalVenta')} WHERE d.id = ?`,
      [id],
    );

    const documento = documentos[0];

    if (!documento) {
      throw new NotFoundException('El documento interno no existe.');
    }

    let cancelacion: DocumentoDetallado['cancelacion'];
    if (coleccion === 'facturas' && documento.estado === 'CANCELADA') {
      const [filas] = await cn.execute<(RowDataPacket & NonNullable<DocumentoDetallado['cancelacion']>)[]>(
        'SELECT motivo, usuario_id AS usuarioId, cancelada_en AS fecha FROM factura_cancelaciones WHERE factura_id = ?',
        [id],
      );
      cancelacion = filas[0];
    }

    const [partidas] = await cn.execute<(RowDataPacket & PartidaDocumento)[]>(
      `SELECT vp.platillo_id AS platilloId, COALESCE(dd.nombre, p.nombre) AS nombre, vp.cantidad,
        vp.precio_unitario AS precioUnitario, vp.importe
      FROM venta_partidas vp JOIN platillos p ON p.id = vp.platillo_id
      LEFT JOIN documento_descripciones dd
        ON dd.venta_partida_id = vp.id AND dd.${columnaDocumento[coleccion]} = ?
      WHERE vp.venta_id = ? ORDER BY vp.id`,
      [id, documento.ventaId],
    );

    return { ...documento, leyenda: leyendaInterna, partidas, ...(cancelacion && { cancelacion }) };
  }

  // Bloquea la venta durante la transacción para evitar operaciones concurrentes incompatibles.
  async ventaBloqueada(cn: PoolConnection, id: number) {
    const [filas] = await cn.execute<(RowDataPacket & VentaBloqueada)[]>(
      'SELECT id, estado, total FROM ventas WHERE id = ? FOR UPDATE',
      [id],
    );

    if (!filas[0]) {
      throw new NotFoundException('La venta no existe.');
    }

    return filas[0];
  }

  // Verifica que el subtotal coincida con la suma de las partidas registradas.
  async partidasConciliadas(cn: PoolConnection, ventaId: number) {
    const [filas] = await cn.execute<(RowDataPacket & { coincide: number })[]>(
      `SELECT v.subtotal = (
        SELECT SUM(vp.importe)
        FROM venta_partidas vp WHERE vp.venta_id = v.id
      ) AS coincide
      FROM ventas v WHERE v.id = ?`,
      [ventaId],
    );

    return filas[0]?.coincide === 1;
  }

  async facturaDeVenta(cn: PoolConnection, ventaId: number) {
    const [filas] = await cn.execute<(RowDataPacket & FacturaBloqueada)[]>(
      'SELECT id, estado FROM facturas WHERE venta_id = ? FOR UPDATE',
      [ventaId],
    );

    return filas[0];
  }

  async facturaBloqueada(cn: PoolConnection, id: number) {
    const [filas] = await cn.execute<(RowDataPacket & FacturaBloqueada)[]>(
      'SELECT id, estado FROM facturas WHERE id = ? FOR UPDATE',
      [id],
    );

    return filas[0];
  }

  async emitirBorrador(cn: PoolConnection, id: number, ventaId: number, usuarioId: number) {
    await cn.execute(
      `UPDATE facturas f JOIN ventas v ON v.id = f.venta_id
      SET f.estado = 'EMITIDA', f.emitida_en = CURRENT_TIMESTAMP(3), f.usuario_id = ?,
        f.subtotal = v.subtotal - v.descuento, f.impuestos = v.impuestos, f.total = v.total
      WHERE f.id = ?`,
      [usuarioId, id],
    );
    await this.guardarDescripciones(cn, 'facturas', id, ventaId);
  }

  async cancelarFactura(cn: PoolConnection, id: number, usuarioId: number, motivo: string) {
    await cn.execute("UPDATE facturas SET estado = 'CANCELADA' WHERE id = ?", [id]);
    await cn.execute(
      'INSERT INTO factura_cancelaciones (factura_id, usuario_id, motivo) VALUES (?, ?, ?)',
      [id, usuarioId, motivo],
    );
  }

  async insertarFactura(cn: PoolConnection, folio: string, ventaId: number, usuarioId: number) {
    // Almacena el subtotal neto para cumplir la restricción total = subtotal + impuestos.
    const [fila] = await cn.execute<ResultSetHeader>(
      `INSERT INTO facturas (
        folio, venta_id, cliente_id, usuario_id, subtotal, impuestos,
        total, estado, emitida_en
      )
      SELECT ?, v.id, v.cliente_id, ?, v.subtotal - v.descuento,
        v.impuestos, v.total, 'EMITIDA', CURRENT_TIMESTAMP(3)
      FROM ventas v WHERE v.id = ?`,
      [folio, usuarioId, ventaId],
    );

    await this.guardarDescripciones(cn, 'facturas', fila.insertId, ventaId);
    return fila.insertId;
  }

  async pagoBloqueado(cn: PoolConnection, id: number) {
    const [filas] = await cn.execute<(RowDataPacket & PagoBloqueado)[]>(
      'SELECT venta_id AS ventaId, estado, monto FROM pagos WHERE id = ? FOR UPDATE',
      [id],
    );

    if (!filas[0]) {
      throw new NotFoundException('El pago no existe.');
    }

    return filas[0];
  }

  // Busca un comprobante previo mediante la huella de la solicitud.
  async comprobantePrevio(cn: PoolConnection, ventaId: number, usuarioId: number, huella: string) {
    const [filas] = await cn.execute<(RowDataPacket & ComprobantePrevio)[]>(
      `SELECT id, tipo, pago_id AS pagoId FROM comprobantes
      WHERE venta_id = ? AND usuario_id = ?
        AND contenido_json->>'$.solicitud' = ? FOR UPDATE`,
      [ventaId, usuarioId, huella],
    );

    return filas[0];
  }

  // Persiste el comprobante con su referencia de idempotencia y leyenda interna.
  async insertarComprobante(
    cn: PoolConnection,
    folio: string,
    solicitud: NuevoComprobante,
    usuarioId: number,
    monto: string,
    huella: string,
  ) {
    const [fila] = await cn.execute<ResultSetHeader>(
      `INSERT INTO comprobantes (
        folio, venta_id, pago_id, usuario_id, tipo, monto, contenido_json
      )
      VALUES (?, ?, ?, ?, ?, ?, JSON_OBJECT('solicitud', ?, 'leyenda', ?))`,
      [
        folio, solicitud.ventaId, solicitud.pagoId ?? null,
        usuarioId, solicitud.tipo, monto, huella, leyendaInterna,
      ],
    );

    await this.guardarDescripciones(cn, 'comprobantes', fila.insertId, solicitud.ventaId);
    return fila.insertId;
  }

  private async guardarDescripciones(cn: PoolConnection, coleccion: Coleccion, id: number, ventaId: number) {
    const columna = columnaDocumento[coleccion];
    await cn.execute(
      `INSERT INTO documento_descripciones (${columna}, venta_partida_id, nombre)
      SELECT ?, vp.id, p.nombre
      FROM venta_partidas vp JOIN platillos p ON p.id = vp.platillo_id
      LEFT JOIN documento_descripciones dd ON dd.${columna} = ? AND dd.venta_partida_id = vp.id
      WHERE vp.venta_id = ? AND dd.venta_partida_id IS NULL`,
      [id, id, ventaId],
    );
  }
}
