import { Body, Controller, Get, Headers, HttpCode, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { responder } from '../comun/respuesta.js';
import { exigirLlave } from '../comun/validacion.js';
import { ComprasService } from './compras.service.js';
import { parsearCancelar, parsearCrearCompra, parsearFiltrosCompras, parsearRecepcion } from './compras.validacion.js';

@Controller('api/compras')
export class ComprasRouter {
  constructor(private readonly service: ComprasService) {}

  @Post()
  async crear(
    @Headers('idempotency-key') llave: string | undefined,
    @Body() cuerpo: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const resultado = await this.service.crear(exigirLlave(llave), parsearCrearCompra(cuerpo));
    return responder(res, resultado);
  }

  @Get()
  listar(@Query() query: Record<string, string | undefined>) {
    return this.service.listar(parsearFiltrosCompras(query));
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.service.obtener(id);
  }

  @Post(':id/cancelar')
  @HttpCode(200)
  cancelar(@Param('id', ParseIntPipe) id: number, @Body() cuerpo: unknown) {
    return this.service.cancelar(id, parsearCancelar(cuerpo));
  }

  @Post(':id/recepcion')
  async recibir(
    @Param('id', ParseIntPipe) id: number,
    @Headers('idempotency-key') llave: string | undefined,
    @Body() cuerpo: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const resultado = await this.service.recibir(id, exigirLlave(llave), parsearRecepcion(cuerpo));
    return responder(res, resultado);
  }
}
