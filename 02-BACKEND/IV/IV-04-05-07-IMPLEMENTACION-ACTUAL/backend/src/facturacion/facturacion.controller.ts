import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ActorId, Roles } from '../shared/auth';
import { IdParams } from '../shared/params';
import { DocumentoDetallado, FiltroDocumentos, ListaDocumentos, NuevaFactura, NuevoComprobante } from './facturacion.dto';
import { ArchivoGenerado, FacturacionService } from './facturacion.service';

// Envía el archivo generado como descarga.
function descargar(res: Response, archivo: ArchivoGenerado): void {
  res.setHeader('Content-Type', archivo.tipo);
  res.setHeader('Content-Disposition', `attachment; filename="${archivo.nombre}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(archivo.contenido);
}

// Expone las operaciones de consulta y emisión de documentos internos.
@Controller()
@ApiTags('Facturación interna')
@ApiBearerAuth()
@Roles('ADMIN', 'CAJERO', 'CONSULTA')
export class FacturacionController {
  constructor(private readonly facturacion: FacturacionService) {}

  // Consulta las facturas internas mediante filtros y paginación.
  @Get('facturas')
  @ApiOperation({
    summary: 'Listar facturas internas',
    description: 'Orden descendente por identificador.',
  })
  @ApiOkResponse({ type: ListaDocumentos })
  facturas(@Query() filtro: FiltroDocumentos): Promise<ListaDocumentos> {
    return this.facturacion.lista('facturas', filtro);
  }

  @Get('facturas/:id')
  @ApiOperation({ summary: 'Consultar una factura interna con sus partidas' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiOkResponse({ type: DocumentoDetallado })
  factura(@Param() recurso: IdParams): Promise<DocumentoDetallado> {
    return this.facturacion.detalle('facturas', recurso.id);
  }

  // Emite una factura interna únicamente para ventas pagadas y conciliadas.
  @Post('facturas')
  @HttpCode(200)
  @Roles('ADMIN', 'CAJERO')
  @ApiOperation({
    summary: 'Generar la factura interna única de una venta',
    description: 'Requiere una venta pagada y conciliada. Devuelve la factura existente al repetir la solicitud. ' +
      'El documento es exclusivamente interno y no tiene validez fiscal.',
  })

  @ApiOkResponse({ type: DocumentoDetallado })
  emitirFactura(@Body() solicitud: NuevaFactura, @ActorId() usuarioId: number): Promise<DocumentoDetallado> {
    return this.facturacion.emitirFactura(solicitud.ventaId, usuarioId, {
      clienteId: solicitud.clienteId,
      usoCfdi: solicitud.usoCfdi,
    });
  }

  @Get('facturas/:id/pdf')
  @ApiOperation({ summary: 'Descargar la representación impresa (PDF) de una factura' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiProduces('application/pdf')
  async facturaPdf(@Param() recurso: IdParams, @Res() res: Response): Promise<void> {
    descargar(res, await this.facturacion.facturaPdf(recurso.id));
  }

  @Get('facturas/:id/xml')
  @ApiOperation({
    summary: 'Descargar el XML de una factura',
    description: 'Estructura del CFDI 4.0 sin sello ni timbre: documento de prueba sin validez fiscal.',
  })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiProduces('application/xml')
  async facturaXml(@Param() recurso: IdParams, @Res() res: Response): Promise<void> {
    descargar(res, await this.facturacion.facturaXml(recurso.id));
  }

  // Consulta los tickets, recibos y notas internas registrados.
  @Get('comprobantes')
  @ApiOperation({
    summary: 'Listar tickets, recibos y notas internos',
    description: 'Orden descendente por identificador.',
  })

  @ApiOkResponse({ type: ListaDocumentos })
  comprobantes(@Query() filtro: FiltroDocumentos): Promise<ListaDocumentos> {
    return this.facturacion.lista('comprobantes', filtro);
  }

  @Get('comprobantes/:id')
  @ApiOperation({ summary: 'Consultar un comprobante interno con sus partidas' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiOkResponse({ type: DocumentoDetallado })
  comprobante(@Param() recurso: IdParams): Promise<DocumentoDetallado> {
    return this.facturacion.detalle('comprobantes', recurso.id);
  }

  @Get('comprobantes/:id/pdf')
  @ApiOperation({ summary: 'Descargar un ticket, recibo o nota en PDF (formato de 80 mm)' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiProduces('application/pdf')
  async comprobantePdf(@Param() recurso: IdParams, @Res() res: Response): Promise<void> {
    descargar(res, await this.facturacion.comprobantePdf(recurso.id));
  }

  // Utiliza una clave de idempotencia para evitar comprobantes duplicados.
  @Post('comprobantes')
  @HttpCode(200)
  @Roles('ADMIN', 'CAJERO')
  @ApiOperation({
    summary: 'Generar un comprobante interno de una venta o de un pago aplicado',
  })

  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Identifica la intención del usuario dentro de esta venta. ' +
      'Conservar la clave y los datos en todos los reintentos.',
    schema: {
      type: 'string',
      pattern: '^[A-Za-z0-9._:-]{1,100}$',
      example: 'recibo-venta2-pago2-01',
    },
  })

  @ApiOkResponse({ type: DocumentoDetallado })
  emitirComprobante(
    @Body() solicitud: NuevoComprobante,
    @ActorId() usuarioId: number,
    @Headers('idempotency-key') llave?: string,
  ): Promise<DocumentoDetallado> {
    return this.facturacion.emitirComprobante(solicitud, usuarioId, llave);
  }
}