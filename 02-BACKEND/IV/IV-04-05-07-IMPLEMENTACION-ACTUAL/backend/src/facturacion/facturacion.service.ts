import { BadRequestException, ConflictException, Injectable, Optional } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PoolConnection } from 'mysql2/promise';
import { admite, RFC_PUBLICO_GENERAL, USOS_CFDI } from '../clientes/catalogos-fiscales';
import { Database, nextFolio } from '../shared/database';
import { EsquemaFiscal } from '../shared/esquema-fiscal';
import { ClienteFiscal, Coleccion, DocumentosRepository } from './documentos.repository';
import { DocumentoDetallado, FiltroDocumentos, ListaDocumentos, NuevoComprobante } from './facturacion.dto';
import { comprobantePdf } from './plantillas/comprobante.plantilla';
import { emisorDesdeEntorno, type Emisor, type ReceptorPlantilla } from './plantillas/datos';
import { facturaPdf, facturaXml } from './plantillas/factura.plantilla';

type VentaParaDocumento = {
  id: number;
  estado: string;
  clienteId?: number | null;
};

export type OpcionesReceptor = { clienteId?: number; usoCfdi?: string };

export interface ArchivoGenerado {
  nombre: string;
  tipo: string;
  contenido: Buffer;
}

// Arma el receptor de la factura a partir del cliente elegido o de público en general.
export function receptorDeFactura(cliente: ClienteFiscal | null, usoSolicitado: string | undefined, emisor: Emisor): ReceptorPlantilla {
  if (!cliente) {
    if (usoSolicitado && usoSolicitado !== 'S01') {
      throw new BadRequestException('Una factura a público en general solo admite el uso S01 (Sin efectos fiscales).');
    }

    return {
      rfc: RFC_PUBLICO_GENERAL,
      nombre: 'PUBLICO EN GENERAL',
      regimenFiscal: '616',
      usoCfdi: 'S01',
      codigoPostal: emisor.lugarExpedicion,
    };
  }

  if (Number(cliente.activo) !== 1) {
    throw new ConflictException(`El cliente "${cliente.nombre}" está inactivo.`);
  }

  const faltantes = [
    !cliente.rfc && 'RFC',
    !cliente.razonSocial && 'razón social',
    !cliente.regimenFiscal && 'régimen fiscal',
    !cliente.codigoPostal && 'código postal',
  ].filter(Boolean);

  if (faltantes.length) {
    throw new ConflictException(
      `Al cliente "${cliente.nombre}" le faltan datos fiscales para facturar: ${faltantes.join(', ')}. Complétalos en Clientes.`,
    );
  }

  const rfc = cliente.rfc as string;
  const usoCfdi = usoSolicitado ?? cliente.usoCfdi ?? 'G03';

  if (rfc !== RFC_PUBLICO_GENERAL && !admite(USOS_CFDI, usoCfdi, rfc)) {
    throw new BadRequestException(`El uso del CFDI ${usoCfdi} no aplica al RFC ${rfc}.`);
  }

  return {
    rfc,
    nombre: cliente.razonSocial as string,
    regimenFiscal: cliente.regimenFiscal as string,
    usoCfdi,
    codigoPostal: cliente.codigoPostal as string,
  };
}

// Valida la clave de idempotencia y genera su huella mediante SHA-256.
export function huellaComprobante(llave: string | undefined): string {
  if (!llave || !/^[A-Za-z0-9._:-]{1,100}$/.test(llave)) {
    throw new BadRequestException('Idempotency-Key debe contener de 1 a 100 letras, dígitos o caracteres . _ : -.');
  }

  return createHash('sha256').update(llave).digest('hex');
}

@Injectable()
export class FacturacionService {
  private readonly emisor: Emisor = emisorDesdeEntorno();

  constructor(
    private readonly db: Database,
    private readonly documentos: DocumentosRepository,
    @Optional() private readonly esquema?: EsquemaFiscal,
  ) {}

  async lista(coleccion: Coleccion, filtro: FiltroDocumentos): Promise<ListaDocumentos> {
    await this.esquema?.asegurar();
    return this.db.transaction((cn) => this.documentos.lista(cn, coleccion, filtro));
  }

  async detalle(coleccion: Coleccion, id: number): Promise<DocumentoDetallado> {
    await this.esquema?.asegurar();
    return this.db.transaction((cn) => this.documentos.detalle(cn, coleccion, id));
  }

  // Emite una factura única por cada venta pagada y conciliada, al cliente elegido o a público en general.
  async emitirFactura(ventaId: number, usuarioId: number, opciones: OpcionesReceptor = {}): Promise<DocumentoDetallado> {
    await this.esquema?.asegurar();

    return this.db.transaction(async (cn) => {
      const venta = await this.documentos.ventaBloqueada(cn, ventaId);

      await this.validarFactura(cn, venta);
      const previa = await this.documentos.facturaDeVenta(cn, ventaId);

      if (previa) {
        return this.documentos.detalle(cn, 'facturas', previa);
      }

      const clienteId = opciones.clienteId ?? venta.clienteId ?? null;
      const cliente = clienteId ? await this.documentos.clienteFiscal(cn, clienteId) : null;
      const receptor = receptorDeFactura(cliente, opciones.usoCfdi, this.emisor);

      const folio = await nextFolio(cn, 'FAC');
      const id = await this.documentos.insertarFactura(cn, folio, ventaId, usuarioId, {
        ...receptor,
        clienteId,
        rfcEmisor: this.emisor.rfc,
      });

      if (clienteId && !venta.clienteId) {
        await this.documentos.asignarClienteSiFalta(cn, ventaId, clienteId);
      }

      return this.documentos.detalle(cn, 'facturas', id);
    }, 'FAC');
  }

  // ---- Descargas: representación impresa (PDF) y XML ----

  async facturaPdf(id: number): Promise<ArchivoGenerado> {
    await this.esquema?.asegurar();
    const datos = await this.db.read((cn) => this.documentos.datosFactura(cn, id, this.emisor.lugarExpedicion));
    return { nombre: `${datos.folio}.pdf`, tipo: 'application/pdf', contenido: facturaPdf(datos, this.emisor) };
  }

  async facturaXml(id: number): Promise<ArchivoGenerado> {
    await this.esquema?.asegurar();
    const datos = await this.db.read((cn) => this.documentos.datosFactura(cn, id, this.emisor.lugarExpedicion));
    return {
      nombre: `${datos.folio}.xml`,
      tipo: 'application/xml; charset=utf-8',
      contenido: Buffer.from(facturaXml(datos, this.emisor), 'utf8'),
    };
  }

  async comprobantePdf(id: number): Promise<ArchivoGenerado> {
    const datos = await this.db.read((cn) => this.documentos.datosComprobante(cn, id));
    return { nombre: `${datos.folio}.pdf`, tipo: 'application/pdf', contenido: comprobantePdf(datos, this.emisor) };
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