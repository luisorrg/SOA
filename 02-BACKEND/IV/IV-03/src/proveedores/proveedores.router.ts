import { Body, Controller, Get, Headers, Param, ParseIntPipe, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { responder } from '../comun/respuesta.js';
import { exigirLlave } from '../comun/validacion.js';
import { ProveedoresService } from './proveedores.service.js';
import {
  parsearCrearProveedor,
  parsearEditarProveedor,
  parsearEstadoProveedor,
  parsearFiltrosProveedores,
} from './proveedores.validacion.js';

@Controller('api/proveedores')
export class ProveedoresRouter {
  constructor(private readonly servicio: ProveedoresService) {}

  @Post()
  async crear(
    @Headers('idempotency-key') llave: string | undefined,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clave = exigirLlave(llave);
    return responder(res, await this.servicio.crear(clave, parsearCrearProveedor(body)));
  }

  @Get()
  listar(@Query() query: Record<string, string | undefined>) {
    return this.servicio.listar(parsearFiltrosProveedores(query));
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.servicio.obtener(id);
  }

  @Patch(':id')
  editar(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.servicio.editar(id, parsearEditarProveedor(body));
  }

  @Patch(':id/estado')
  cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.servicio.cambiarEstado(id, parsearEstadoProveedor(body));
  }
}
