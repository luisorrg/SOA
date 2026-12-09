import { Body, Controller, Get, Headers, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { MovimientosService } from './movimientos.service.js';
import { responder } from './respuesta.js';
import {
  exigirLlave,
  parsearAjuste,
  parsearCaducidad,
  parsearEntradas,
  parsearFiltros,
  parsearMerma,
} from './validacion.js';

/**
 * Entradas, mermas, bajas por caducidad, ajustes e historial.
 * Todas las escrituras exigen el encabezado Idempotency-Key y el usuarioId en el cuerpo.
 */
@Controller('api/movimientos')
export class MovimientosRouter {
  constructor(private readonly servicio: MovimientosService) {}

  // GET /api/movimientos?ingredienteId=&loteId=&tipo=&origenTipo=&origenId=&usuarioId=&desde=&hasta=&orden=&limite=&desplazamiento=
  // Historial (kardex). Con loteId y orden=asc se ve el kardex del lote con su saldo corrido.
  @Get()
  listar(@Query() query: Record<string, string | undefined>) {
    return this.servicio.listarMovimientos(parsearFiltros(query));
  }

  // GET /api/movimientos/:id
  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.servicio.obtenerMovimiento(id);
  }

  // POST /api/movimientos/entradas
  // Crea un lote nuevo por cada línea y registra su ENTRADA. Es lo que usa IV-03 al confirmar una recepción.
  @Post('entradas')
  async entradas(
    @Body() body: unknown,
    @Headers('idempotency-key') llave: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clave = exigirLlave(llave);
    return responder(res, await this.servicio.registrarEntradas(clave, parsearEntradas(body)));
  }

  // POST /api/movimientos/mermas
  @Post('mermas')
  async mermas(
    @Body() body: unknown,
    @Headers('idempotency-key') llave: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clave = exigirLlave(llave);
    return responder(res, await this.servicio.registrarMerma(clave, parsearMerma(body)));
  }

  // POST /api/movimientos/caducidad
  // Con loteId da de baja ese lote vencido; sin loteId, todos los vencidos con saldo.
  @Post('caducidad')
  async caducidad(
    @Body() body: unknown,
    @Headers('idempotency-key') llave: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clave = exigirLlave(llave);
    return responder(res, await this.servicio.registrarBajaCaducidad(clave, parsearCaducidad(body)));
  }

  // POST /api/movimientos/ajustes
  @Post('ajustes')
  async ajustes(
    @Body() body: unknown,
    @Headers('idempotency-key') llave: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clave = exigirLlave(llave);
    return responder(res, await this.servicio.registrarAjuste(clave, parsearAjuste(body)));
  }
}
