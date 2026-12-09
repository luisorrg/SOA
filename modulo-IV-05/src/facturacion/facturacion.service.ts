import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PoolConnection } from 'mysql2/promise';
import { Database, nextFolio } from '../shared/database';
import { Coleccion, DocumentosRepository } from './documentos.repository';
import { DocumentoDetallado, FiltroDocumentos, ListaDocumentos, NuevoComprobante } from './facturacion.dto';

type VentaParaDocumento = {
  id: number;
  estado: string;
};

// Valida la clave de idempotencia y genera su huella mediante SHA-256.
export function huellaComprobante(llave: string | undefined): string {
  if (!llave || !/^[A-Za-z0-9._:-]{1,100}$/.test(llave)) {
    throw new BadRequestException('Idempotency-Key debe contener de 1 a 100 letras, dígitos o caracteres . _ : -.');
  }

  return createHash('sha256').update(llave).digest('hex');
}

@Injectable()
export class FacturacionService {
  constructor(
    private readonly db: Database,
    private readonly documentos: DocumentosRepository,
  ) {}

  lista(coleccion: Coleccion, filtro: FiltroDocumentos): Promise<ListaDocumentos> {
    return this.db.transaction((cn) => this.documentos.lista(cn, coleccion, filtro));
  }

  detalle(coleccion: Coleccion, id: number): Promise<DocumentoDetallado> {
    return this.db.transaction((cn) => this.documentos.detalle(cn, coleccion, id));
  }

  // Emite una factura interna única por cada venta pagada y conciliada.
  emitirFactura(ventaId: number, usuarioId: number): Promise<DocumentoDetallado> {
    return this.db.transaction(async (cn) => {
      const venta = await this.documentos.ventaBloqueada(cn, ventaId);

      await this.validarFactura(cn, venta);
      const previa = await this.documentos.facturaDeVenta(cn, ventaId);

      if (previa) {
        if (previa.estado === 'CANCELADA') {
          throw new ConflictException('La factura de esta venta está cancelada.');
        }

        if (previa.estado === 'BORRADOR') {
          await this.documentos.emitirBorrador(cn, previa.id, ventaId, usuarioId);
        }

        return this.documentos.detalle(cn, 'facturas', previa.id);
      }

      const folio = await nextFolio(cn, 'FAC');
      const id = await this.documentos.insertarFactura(cn, folio, ventaId, usuarioId);

      return this.documentos.detalle(cn, 'facturas', id);
    }, 'FAC');
  }

  cancelarFactura(id: number, usuarioId: number, motivo: string): Promise<DocumentoDetallado> {
    return this.db.transaction(async (cn) => {
      const factura = await this.documentos.facturaBloqueada(cn, id);
      if (!factura) {
        throw new NotFoundException('La factura interna no existe.');
      }

      if (factura.estado === 'BORRADOR') {
        throw new ConflictException('Solo se pueden cancelar facturas emitidas.');
      }

      if (factura.estado === 'EMITIDA') {
        await this.documentos.cancelarFactura(cn, id, usuarioId, motivo);
      }

      return this.documentos.detalle(cn, 'facturas', id);
    });
  }

  // Genera comprobantes por el total de una venta o por un pago aplicado.
  emitirComprobante(solicitud: NuevoComprobante, usuarioId: number, llave: string | undefined): Promise<DocumentoDetallado> {
    const huella = huellaComprobante(llave);

    return this.db.transaction(async (cn) => {
      const venta = await this.documentos.ventaBloqueada(cn, solicitud.ventaId);
      const previo = await this.documentos.comprobantePrevio(cn, venta.id, usuarioId, huella);

      // Recupera el comprobante anterior si se repite la misma solicitud.
      if (previo) {
        if (previo.tipo !== solicitud.tipo || previo.pagoId !== (solicitud.pagoId ?? null)) {
          throw new ConflictException('La clave ya identifica otro comprobante de esta venta.');
        }

        return this.documentos.detalle(cn, 'comprobantes', previo.id);
      }

      await this.validarComprobante(cn, venta);
      let monto = venta.total;

      // Cuando se especifica un pago, el comprobante ampara únicamente su importe.
      if (solicitud.pagoId !== undefined) {
        const pago = await this.documentos.pagoBloqueado(cn, solicitud.pagoId);

        if (pago.ventaId !== venta.id || pago.estado !== 'APLICADO') {
          throw new ConflictException('El pago debe estar aplicado a esta venta.');
        }

        monto = pago.monto;
      }

      const folio = await nextFolio(cn, 'T');
      const id = await this.documentos.insertarComprobante(cn, folio, solicitud, usuarioId, monto, huella);

      return this.documentos.detalle(cn, 'comprobantes', id);
    }, 'T');
  }

  // La facturación interna requiere que la venta esté completamente liquidada.
  private async validarFactura(cn: PoolConnection, venta: VentaParaDocumento): Promise<void> {
    if (venta.estado !== 'PAGADA') {
      throw new ConflictException('Solo se pueden emitir facturas de ventas pagadas.');
    }

    await this.validarPartidasConciliadas(cn, venta.id);
  }

  // Los comprobantes admiten pagos parciales, pero no ventas canceladas o reembolsadas.
  private async validarComprobante(cn: PoolConnection, venta: VentaParaDocumento): Promise<void> {
    if (venta.estado === 'CANCELADA' || venta.estado === 'REEMBOLSADA') {
      throw new ConflictException('La venta ya está cancelada o reembolsada.');
    }

    await this.validarPartidasConciliadas(cn, venta.id);
  }

  // Garantiza que los importes de las partidas coincidan con el subtotal registrado.
  private async validarPartidasConciliadas(cn: PoolConnection, ventaId: number): Promise<void> {
    const conciliadas = await this.documentos.partidasConciliadas(cn, ventaId);

    if (!conciliadas) {
      throw new ConflictException('Las partidas de la venta deben coincidir con el subtotal registrado.');
    }
  }
}
