import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { MovimientosService } from './movimientos.service.js';
import { responder } from './respuesta.js';
import {
  exigirId,
  exigirLlave,
  exigirObjeto,
  parsearAjusteConteo,
  parsearConteo,
} from './validacion.js';

const ESTADOS_CONTEO = ['REGISTRADO', 'AJUSTADO', 'DESCARTADO'];

/** Conteos físicos: se registran sin tocar saldos y un AJUSTE autorizado los aplica (RN-19). */
@Controller('api/conteos')
export class ConteosRouter {
  constructor(private readonly servicio: MovimientosService) {}

  // POST /api/conteos
  @Post()
  async crear(
    @Body() body: unknown,
    @Headers('idempotency-key') llave: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clave = exigirLlave(llave);
    return responder(res, await this.servicio.registrarConteo(clave, parsearConteo(body)));
  }

  // GET /api/conteos?estado=REGISTRADO|AJUSTADO|DESCARTADO
  @Get()
  listar(@Query('estado') estado?: string) {
    if (estado !== undefined && !ESTADOS_CONTEO.includes(estado)) {
      throw new BadRequestException(`estado debe ser uno de: ${ESTADOS_CONTEO.join(', ')}`);
    }
    return this.servicio.listarConteos(estado);
  }

  // GET /api/conteos/:id
  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.servicio.obtenerConteo(id);
  }

  // POST /api/conteos/:id/ajustar  · convierte las diferencias en movimientos AJUSTE (origen CONTEO)
  @Post(':id/ajustar')
  async ajustar(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
    @Headers('idempotency-key') llave: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clave = exigirLlave(llave);
    return responder(res, await this.servicio.ajustarConteo(clave, id, parsearAjusteConteo(body)));
  }

  // POST /api/conteos/:id/descartar
  @Post(':id/descartar')
  @HttpCode(200)
  descartar(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const usuarioId = exigirId(exigirObjeto(body).usuarioId, 'usuarioId');
    return this.servicio.descartarConteo(id, usuarioId);
  }
}
