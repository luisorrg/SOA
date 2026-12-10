import { Injectable, NotFoundException } from '@nestjs/common';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { RFC_PUBLICO_GENERAL } from '../clientes/catalogos-fiscales';
import { Documento, DocumentoDetallado, FiltroDocumentos, ListaDocumentos, NuevoComprobante, PartidaDocumento, TipoComprobante, leyendaInterna } from './facturacion.dto';
import type { DatosComprobante, DatosFactura, PagoPlantilla, PartidaPlantilla, ReceptorPlantilla, VentaPlantilla } from './plantillas/datos';

export type Coleccion = 'facturas' | 'comprobantes';

type VentaBloqueada = { id: number; estado: string; total: string; clienteId?: number | null };

// Datos fiscales del cliente que se copian a la factura al emitirla.
export type ClienteFiscal = {
  id: number;
  nombre: string;
  activo: number;
  rfc: string | null;
  razonSocial: string | null;
  regimenFiscal: string | null;
  codigoPostal: string | null;
  usoCfdi: string | null;
};
type PagoBloqueado = { estado: string; monto: string; ventaId: number };
type ComprobantePrevio = { id: number; tipo: TipoComprobante; pagoId: number | null };

// Unifica los campos de facturas y comprobantes para utilizar un contrato común.
const proyecciones = {
  facturas: `'FACTURA' AS tipo, NULL AS pagoId, d.total AS monto, COALESCE(d.emitida_en, d.creado_en) AS fecha,
    COALESCE(c.nombre, d.razon_social) AS cliente, d.cliente_id AS clienteId,
    d.rfc_receptor AS rfcReceptor, d.razon_social AS razonSocial, d.regimen_fiscal AS regimenFiscal,
    d.uso_cfdi AS usoCfdi, d.uuid_fiscal AS uuidFiscal`,
  comprobantes: `d.tipo, d.pago_id AS pagoId, d.monto, d.emitido_en AS fecha,
    COALESCE(c.nombre, 'Público en general') AS cliente, v.cliente_id AS clienteId`,
} satisfies Record<Coleccion, string>;

// La factura muestra a su receptor; el comprobante, al cliente de la venta.
const clientes = {
  facturas: 'LEFT JOIN clientes c ON c.id = d.cliente_id',
  comprobantes: 'LEFT JOIN clientes c ON c.id = v.cliente_id',
} satisfies Record<Coleccion, string>;

function consultaDocumento(coleccion: Coleccion, extra = '') {
  return `SELECT d.id, d.folio, d.venta_id AS ventaId, v.folio AS ventaFolio, d.estado,
    ${proyecciones[coleccion]} ${extra}
    FROM ${coleccion} d JOIN ventas v ON v.id = d.venta_id ${clientes[coleccion]}`;
}

const sumaPagada = `(
  SELECT COALESCE(SUM(p.monto), 0.00) FROM pagos p
  WHERE p.venta_id = v.id AND p.estado = 'APLICADO'
)`;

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

    const [partidas] = await cn.execute<(RowDataPacket & PartidaDocumento)[]>(
      `SELECT vp.platillo_id AS platilloId, p.nombre, vp.cantidad,
        vp.precio_unitario AS precioUnitario, vp.importe
      FROM venta_partidas vp JOIN platillos p ON p.id = vp.platillo_id
      WHERE vp.venta_id = ? ORDER BY vp.id`,
      [documento.ventaId],
    );

    return { ...documento, leyenda: leyendaInterna, partidas };
  }

  // Bloquea la venta durante la transacción para evitar operaciones concurrentes incompatibles.
  async ventaBloqueada(cn: PoolConnection, id: number) {
    const [filas] = await cn.execute<(RowDataPacket & VentaBloqueada)[]>(
      'SELECT id, estado, total, cliente_id AS clienteId FROM ventas WHERE id = ? FOR UPDATE',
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
    const [filas] = await cn.execute<(RowDataPacket & { id: number })[]>(
      'SELECT id FROM facturas WHERE venta_id = ? FOR UPDATE',
      [ventaId],
    );

    return filas[0]?.id;
  }

  async insertarFactura(
    cn: PoolConnection,
    folio: string,
    ventaId: number,
    usuarioId: number,
    receptor?: ReceptorPlantilla & { clienteId: number | null; rfcEmisor: string },
  ) {
    // Almacena el subtotal neto para cumplir la restricción total = subtotal + impuestos.
    if (!receptor) {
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

      return fila.insertId;
    }

    // Copia los datos fiscales del receptor: la factura no cambia si después se edita el cliente.
    const [fila] = await cn.execute<ResultSetHeader>(
      `INSERT INTO facturas (
        folio, venta_id, cliente_id, usuario_id, rfc_emisor, rfc_receptor, razon_social,
        regimen_fiscal, uso_cfdi, codigo_postal_receptor, subtotal, impuestos,
        total, estado, emitida_en
      )
      SELECT ?, v.id, ?, ?, ?, ?, ?, ?, ?, ?, v.subtotal - v.descuento,
        v.impuestos, v.total, 'EMITIDA', CURRENT_TIMESTAMP(3)
      FROM ventas v WHERE v.id = ?`,
      [
        folio, receptor.clienteId, usuarioId, receptor.rfcEmisor, receptor.rfc, receptor.nombre,
        receptor.regimenFiscal, receptor.usoCfdi, receptor.codigoPostal, ventaId,
      ],
    );

    return fila.insertId;
  }

  async clienteFiscal(cn: PoolConnection, id: number): Promise<ClienteFiscal> {
    const [filas] = await cn.execute<(RowDataPacket & ClienteFiscal)[]>(
      `SELECT id, nombre, activo, rfc, razon_social AS razonSocial, regimen_fiscal AS regimenFiscal,
        codigo_postal AS codigoPostal, uso_cfdi AS usoCfdi
      FROM clientes WHERE id = ?`,
      [id],
    );

    if (!filas[0]) {
      throw new NotFoundException('El cliente no existe.');
    }

    return filas[0];
  }

  // Si la venta no tenía cliente, queda ligada al receptor de su factura.
  async asignarClienteSiFalta(cn: PoolConnection, ventaId: number, clienteId: number) {
    await cn.execute('UPDATE ventas SET cliente_id = ? WHERE id = ? AND cliente_id IS NULL', [clienteId, ventaId]);
  }

  // ---- Datos para las plantillas PDF y XML ----

  private async ventaParaPlantilla(cn: PoolConnection, ventaId: number) {
    const [ventas] = await cn.execute<(RowDataPacket & VentaPlantilla)[]>(
      `SELECT v.folio, v.subtotal, v.descuento, v.impuestos, v.total,
        CAST(v.vendido_en AS CHAR) AS vendidoEn, ${sumaPagada} AS pagado,
        (SELECT c.nombre FROM clientes c WHERE c.id = v.cliente_id) AS cliente
      FROM ventas v WHERE v.id = ?`,
      [ventaId],
    );

    const [partidas] = await cn.execute<(RowDataPacket & PartidaPlantilla)[]>(
      `SELECT vp.platillo_id AS platilloId, p.nombre, vp.cantidad,
        vp.precio_unitario AS precioUnitario, vp.importe
      FROM venta_partidas vp JOIN platillos p ON p.id = vp.platillo_id
      WHERE vp.venta_id = ? ORDER BY vp.id`,
      [ventaId],
    );

    return { venta: { ...ventas[0] } as VentaPlantilla, partidas: partidas.map((p) => ({ ...p })) };
  }

  async datosFactura(cn: PoolConnection, id: number, lugarExpedicion: string): Promise<DatosFactura> {
    type FilaFactura = Omit<DatosFactura, 'receptor' | 'venta' | 'partidas' | 'pagos'> & {
      ventaId: number;
      rfc: string;
      nombre: string;
      regimenFiscal: string | null;
      usoCfdi: string | null;
      codigoPostal: string | null;
      regimenCliente: string | null;
      codigoPostalCliente: string | null;
    };

    const [filas] = await cn.execute<(RowDataPacket & FilaFactura)[]>(
      `SELECT f.folio, f.estado, CAST(COALESCE(f.emitida_en, f.creado_en) AS CHAR) AS fecha,
        f.uuid_fiscal AS uuidFiscal, f.subtotal, f.impuestos, f.total, f.venta_id AS ventaId,
        f.rfc_receptor AS rfc, f.razon_social AS nombre, f.regimen_fiscal AS regimenFiscal,
        f.uso_cfdi AS usoCfdi, f.codigo_postal_receptor AS codigoPostal,
        c.regimen_fiscal AS regimenCliente, c.codigo_postal AS codigoPostalCliente,
        u.nombre AS emitidoPor
      FROM facturas f
      LEFT JOIN clientes c ON c.id = f.cliente_id
      LEFT JOIN usuarios u ON u.id = f.usuario_id
      WHERE f.id = ?`,
      [id],
    );

    const fila = filas[0];

    if (!fila) {
      throw new NotFoundException('La factura no existe.');
    }

    const publico = fila.rfc === RFC_PUBLICO_GENERAL;
    const { venta, partidas } = await this.ventaParaPlantilla(cn, fila.ventaId);

    const [pagos] = await cn.execute<(RowDataPacket & PagoPlantilla)[]>(
      `SELECT folio, metodo, monto, referencia, CAST(pagado_en AS CHAR) AS pagadoEn
      FROM pagos WHERE venta_id = ? AND estado = 'APLICADO' ORDER BY pagado_en, id`,
      [fila.ventaId],
    );

    // Las facturas registradas antes de guardar el receptor completo toman lo que falte del cliente.
    return {
      folio: fila.folio,
      estado: fila.estado,
      fecha: fila.fecha,
      uuidFiscal: fila.uuidFiscal,
      subtotal: fila.subtotal,
      impuestos: fila.impuestos,
      total: fila.total,
      emitidoPor: fila.emitidoPor,
      receptor: {
        rfc: fila.rfc,
        nombre: fila.nombre,
        regimenFiscal: fila.regimenFiscal ?? fila.regimenCliente ?? (publico ? '616' : ''),
        usoCfdi: fila.usoCfdi ?? (publico ? 'S01' : 'G03'),
        codigoPostal: fila.codigoPostal ?? fila.codigoPostalCliente ?? lugarExpedicion,
      },
      venta,
      partidas,
      pagos: pagos.map((p) => ({ ...p })),
    };
  }

  async datosComprobante(cn: PoolConnection, id: number): Promise<DatosComprobante> {
    type FilaComprobante = Omit<DatosComprobante, 'venta' | 'partidas' | 'pago'> & { ventaId: number; pagoId: number | null };

    const [filas] = await cn.execute<(RowDataPacket & FilaComprobante)[]>(
      `SELECT d.folio, d.tipo, d.estado, CAST(d.emitido_en AS CHAR) AS fecha, d.monto,
        d.venta_id AS ventaId, d.pago_id AS pagoId, u.nombre AS emitidoPor
      FROM comprobantes d LEFT JOIN usuarios u ON u.id = d.usuario_id
      WHERE d.id = ?`,
      [id],
    );

    const fila = filas[0];

    if (!fila) {
      throw new NotFoundException('El comprobante no existe.');
    }

    const { venta, partidas } = await this.ventaParaPlantilla(cn, fila.ventaId);
    let pago: PagoPlantilla | null = null;

    if (fila.pagoId) {
      const [pagos] = await cn.execute<(RowDataPacket & PagoPlantilla)[]>(
        `SELECT folio, metodo, monto, referencia, CAST(pagado_en AS CHAR) AS pagadoEn
        FROM pagos WHERE id = ?`,
        [fila.pagoId],
      );

      pago = pagos[0] ? { ...pagos[0] } : null;
    }

    const { ventaId: _venta, pagoId: _pago, ...documento } = fila;
    void _venta;
    void _pago;

    return { ...documento, venta, partidas, pago };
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

    return fila.insertId;
  }
}