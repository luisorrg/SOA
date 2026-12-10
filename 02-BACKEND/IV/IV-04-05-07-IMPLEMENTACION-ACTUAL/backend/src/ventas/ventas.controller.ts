import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiHeader, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ActorId, Roles } from '../shared/auth';
import { IdParams } from '../shared/params';
import { CancelarVentaDto, CrearPagoDto, CrearVentaDto, DetalleVenta, HistorialPagos, ListaVentasDto, PaginaVentas, Pago } from './ventas.dto';
import { patronLlavePago } from './ventas.domain';
import { VentasService } from './ventas.service';

// Identificador de venta reutilizado en la documentación OpenAPI.
const idVenta = {
  name: 'id',
  description: 'Identificador de la venta.',
  type: Number,
  example: 2,
};

@ApiTags('Ventas y pagos')
@ApiBearerAuth()
@Roles('ADMIN', 'CAJERO', 'CONSULTA')
@Controller('ventas')
export class VentasController {
  constructor(private readonly ventas: VentasService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar ventas',
    description: 'Orden descendente por fecha y por ID. El filtro de estado se aplica también al conteo.',
  })
  @ApiOkResponse({ type: PaginaVentas })
  listar(@Query() filtros: ListaVentasDto): Promise<PaginaVentas> {
    return this.ventas.listar(filtros);
  }

  @Post()
  @Roles('ADMIN', 'CAJERO')
  @ApiOperation({
    summary: 'Cobrar un pedido',
    description: 'Crea una venta pendiente a partir de las partidas y precios originales. ' +
      'Un reintento para el mismo pedido devuelve su venta existente.',
  })
  @ApiCreatedResponse({ type: DetalleVenta })
  @ApiOkResponse({ type: DetalleVenta, description: 'Ya existe una venta para el pedido.' })
  @ApiNotFoundResponse({ description: 'Pedido inexistente.' })
  @ApiConflictResponse({ description: 'Pedido cancelado, sin partidas o con importes fuera de rango.' })
  async crear(
    @Body() entrada: CrearVentaDto,
    @ActorId() actor: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<DetalleVenta> {
    const resultado = await this.ventas.crear(entrada.pedidoId, actor, entrada.clienteId);

    // Devuelve 201 para una nueva venta y 200 cuando ya existe.
    res.status(resultado.creado ? 201 : 200);
    return resultado.recurso;
  }

  @Get(':id')
  @ApiParam(idVenta)
  @ApiOperation({ summary: 'Consultar venta, partidas y saldo cobrable' })
  @ApiOkResponse({ type: DetalleVenta })
  @ApiNotFoundResponse({ description: 'Venta inexistente.' })
  detalle(@Param() { id }: IdParams): Promise<DetalleVenta> {
    return this.ventas.detalle(id);
  }

  @Get(':id/pagos')
  @ApiParam(idVenta)
  @ApiOperation({ summary: 'Consultar el historial de pagos de una venta' })
  @ApiOkResponse({ type: HistorialPagos })
  @ApiNotFoundResponse({ description: 'Venta inexistente.' })
  historial(@Param() { id }: IdParams): Promise<HistorialPagos> {
    return this.ventas.historial(id);
  }

  @Post(':id/pagos')
  @ApiParam(idVenta)
  @Roles('ADMIN', 'CAJERO')
  @ApiOperation({
    summary: 'Registrar un pago completo o parcial',
    description: 'Conserve la llave al reintentar la misma operación contra la misma venta. ' +
      'Un pago distinto requiere otra llave. La liquidación cambia el estado a PAGADA.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Llave estable de la operación de pago, sensible a mayúsculas.',
    schema: {
      type: 'string',
      pattern: patronLlavePago.source,
      example: 'caja01-pago-000001',
    },
  })
  @ApiCreatedResponse({ type: Pago })
  @ApiOkResponse({ type: Pago, description: 'Reintento reconocido. Se devuelve el pago previamente aplicado.' })
  @ApiNotFoundResponse({ description: 'Venta inexistente.' })
  @ApiConflictResponse({
    description: 'Saldo insuficiente, estado incompatible o llave reutilizada con otros datos.',
  })
  async pagar(
    @Param() { id }: IdParams,
    @ActorId() actor: number,
    @Body() entrada: CrearPagoDto,
    @Headers('idempotency-key') llave: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Pago> {
    const resultado = await this.ventas.pagar(id, actor, llave, entrada);

    // Los reintentos idempotentes recuperan el pago sin duplicarlo.
    res.status(resultado.creado ? 201 : 200);
    return resultado.recurso;
  }

  @Post(':id/cancelacion')
  @HttpCode(200)
  @ApiParam(idVenta)
  @Roles('ADMIN', 'CAJERO')
  @ApiOperation({
    summary: 'Cancelar una venta pendiente sin pagos',
    description: 'Requiere motivo y una venta pendiente sin pagos registrados ' +
      'ni documentos internos vigentes. Cualquier pago registrado impide ' +
      'la cancelación, independientemente de su estado. Repetir con el ' +
      'mismo usuario y motivo devuelve la cancelación previa.',
  })
  @ApiOkResponse({ type: DetalleVenta })
  @ApiNotFoundResponse({ description: 'Venta inexistente.' })
  @ApiConflictResponse({
    description: 'El estado de la venta, la existencia de cualquier pago registrado ' +
      'o los documentos internos vigentes impiden la cancelación.',
  })
  cancelar(
    @Param() { id }: IdParams,
    @ActorId() actor: number,
    @Body() entrada: CancelarVentaDto,
  ): Promise<DetalleVenta> {
    return this.ventas.cancelar(id, actor, entrada.motivo);
  }
}